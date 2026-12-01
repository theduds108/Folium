// Alertas de vagas por e-mail (01/12/2026): começa desligado, aluno e contratante escolhem frequência,
// o "Parar de receber" do e-mail funciona sem login (com confirmação) e vale só com o código certo.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const estado = async () => (await fetch(MOCK + "/__state")).json();
const patch = (t, q, b) => fetch(`${MOCK}/rest/v1/${t}?${q}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } };
const semRolagem = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function entrar(page, usuario) {
  await page.goto(BASE + "/entrar/");
  await page.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(2000);
}

(async () => { const browser = await chromium.launch(); try {
  await patch("contas", "id=eq.u-aluna", { tour_visto_em: "2026-11-01T00:00:00Z", aprovada_em: "2026-11-01T00:00:00Z" });
  await patch("contas", "id=eq.u-empresa", { aprovada_em: "2026-11-01T00:00:00Z" });
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "ana@x.com", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });

  // ---- Visitante: /alertas pede login
  const ctxV = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await ctxV.addInitScript(TOUR);
  const vis = await ctxV.newPage();
  await vis.goto(BASE + "/alertas/"); await vis.waitForTimeout(1200);
  ok("visitante é convidado a entrar", await vis.getByText("Entre para escolher seus alertas").isVisible());

  // ---- Aluna no celular
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctxA.addInitScript(TOUR);
  const aluna = await ctxA.newPage();
  const erros = []; aluna.on("pageerror", (e) => erros.push(e.message));
  await entrar(aluna, "ana");
  await aluna.waitForURL("**/meu-perfil/**"); await aluna.waitForTimeout(1500);
  ok("resumo no editor começa desligado", await aluna.getByText("Receba vagas novas do mural que combinam com o seu portfólio.").isVisible());
  await aluna.getByRole("link", { name: /Escolher meus alertas/ }).click(); await aluna.waitForTimeout(1200);
  ok("abre /alertas na mesma aba", aluna.url().includes("/alertas") && ctxA.pages().length === 1);
  ok("começa em Desligado", await aluna.getByLabel("Desligado").isChecked());
  ok("exigência só aparece depois de ligar", (await aluna.getByText("Quais vagas?").count()) === 0);
  await aluna.getByLabel(/Toda semana/).check({ force: true }); await aluna.waitForTimeout(800);
  let a = ((await estado()).db.alertas_preferencias || [])[0];
  ok("ligou semanal e guardou", a && a.frequencia === "semanal" && a.exigencia === "combina", JSON.stringify(a));
  ok("avisa que o envio ainda não foi ativado", await aluna.getByText(/começam quando a equipe ativar/).isVisible());
  await aluna.getByLabel("Só as que combinam muito").check({ force: true }); await aluna.waitForTimeout(800);
  a = ((await estado()).db.alertas_preferencias || [])[0];
  ok("exigência alta guardada", a.exigencia === "combina_muito");
  ok("sem rolagem lateral", await semRolagem(aluna));
  ok("semanal marcado como recomendado", await aluna.getByText("recomendado").isVisible());
  ok("diário avisa do teto de 3 por semana", (await aluna.getByLabel("Todo dia").click(), await aluna.waitForTimeout(500), await aluna.getByText("No máximo 3 e-mails por semana").isVisible()));
  const caixa = await aluna.locator(".cartao-alertas").boundingBox();
  ok("cartão compacto no celular (menos de 660px de altura)", caixa && caixa.height < 660, String(caixa && Math.round(caixa.height)));
  await aluna.getByLabel(/Toda semana/).click(); await aluna.waitForTimeout(500);
  await aluna.screenshot({ path: "testes/e2e/capturas/alertas-390.png", fullPage: true });
  await aluna.goto(BASE + "/meu-perfil/"); await aluna.waitForTimeout(1500);
  ok("resumo mostra ligado", await aluna.getByText("Ligado: uma vez por semana.").isVisible());

  // ---- Parar de receber pelo link do e-mail (sem login)
  const ctxS = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await ctxS.addInitScript(TOUR);
  const sair = await ctxS.newPage();
  await sair.goto(BASE + "/alertas/sair/?t=" + a.token); await sair.waitForTimeout(1000);
  a = ((await estado()).db.alertas_preferencias || [])[0];
  ok("abrir o link sozinho NÃO desliga", a.frequencia === "semanal");
  await sair.getByRole("button", { name: "Parar de receber" }).click(); await sair.waitForTimeout(800);
  a = ((await estado()).db.alertas_preferencias || [])[0];
  ok("botão desliga sem login", a.frequencia === "desligado");
  ok("confirma na tela", await sair.getByText("você não vai mais receber alertas").isVisible());
  await sair.goto(BASE + "/alertas/sair/?t=nao-e-um-codigo"); await sair.waitForTimeout(800);
  ok("código inválido é recusado", await sair.getByText("Este link não vale mais ou já foi usado.").isVisible());
  await sair.goto(BASE + "/alertas/sair/?t=00000000-0000-4000-8000-000000000000"); await sair.waitForTimeout(500);
  await sair.getByRole("button", { name: "Parar de receber" }).click(); await sair.waitForTimeout(800);
  ok("código desconhecido não desliga ninguém", await sair.getByText("Este link não vale mais ou já foi usado.").isVisible());
  ok("sem erros de JS (aluna)", erros.length === 0, erros.join(" | "));

  // ---- Contratante no computador
  const ctxC = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: "reduce" });
  await ctxC.addInitScript(TOUR);
  const emp = await ctxC.newPage();
  await entrar(emp, "empresa");
  await emp.goto(BASE + "/painel/"); await emp.waitForTimeout(1500);
  ok("painel do contratante tem o cartão", await emp.getByText("Receba alunos que combinam com as vagas que você publicou.").isVisible());
  await emp.getByRole("link", { name: /Escolher meus alertas/ }).click(); await emp.waitForTimeout(1200);
  ok("texto do contratante não promete dados do aluno", await emp.getByText(/sem nome nem contato do aluno/).isVisible());
  await emp.getByLabel("Todo dia").check({ force: true }); await emp.waitForTimeout(800);
  const todos = (await estado()).db.alertas_preferencias;
  ok("contratante guardou diário", todos.some((x) => x.id === "u-empresa" && x.frequencia === "diario"));
  ok("pergunta é sobre talentos", await emp.getByText("Quais talentos?").isVisible());
  await emp.screenshot({ path: "testes/e2e/capturas/alertas-1366.png" });
} catch (e) { out.push("FAIL erro no teste: " + e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
