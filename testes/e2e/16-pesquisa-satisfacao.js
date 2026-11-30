// Pesquisa de satisfação (30/11/2026): aluna e contratante respondem, autorizam (ou não) o depoimento,
// a equipe publica, o depoimento aparece na página inicial e some quando a autora retira a autorização.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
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
  await fetch(`${MOCK}/rest/v1/contas?id=eq.u-aluna`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ tour_visto_em: "2026-11-01T00:00:00Z", aprovada_em: "2026-11-01T00:00:00Z" }) });
  await fetch(`${MOCK}/rest/v1/contas?id=eq.u-empresa`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ aprovada_em: "2026-11-01T00:00:00Z" }) });
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "ana@x.com", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  await post("equipe", { id: "u-gi" });

  // ---- Aluna no celular: convite no editor, responde a pesquisa e autoriza com o nome
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctxA.addInitScript(TOUR);
  const aluna = await ctxA.newPage();
  const erros = []; aluna.on("pageerror", (e) => erros.push(e.message));
  await entrar(aluna, "ana");
  await aluna.waitForURL("**/meu-perfil/**"); await aluna.waitForTimeout(1500);
  ok("convite da pesquisa no editor", await aluna.getByText("Como está sendo o Fólium para você?").isVisible());
  await aluna.getByRole("link", { name: "Responder", exact: true }).click(); await aluna.waitForTimeout(1500);
  ok("convite abre a aba da pesquisa", await aluna.getByRole("tab", { name: /Pesquisa rápida/ }).getAttribute("aria-selected") === "true");
  ok("mesma aba do navegador", ctxA.pages().length === 1);
  ok("pesquisa sem rolagem lateral", await semRolagem(aluna));
  await aluna.getByRole("button", { name: "Enviar respostas" }).click();
  ok("pede a nota antes de enviar", await aluna.getByText("Escolha uma nota de 1 a 5").isVisible());
  await aluna.getByLabel(/5 Excelente/).check({ force: true });
  await aluna.getByLabel("9 de 10").check({ force: true });
  await aluna.getByLabel("Fácil", { exact: true }).check({ force: true });
  await aluna.getByLabel("Montar o portfólio").check({ force: true });
  const autorizar = aluna.getByLabel(/Autorizo o Fólium/);
  ok("autorização travada sem comentário", await autorizar.isDisabled());
  await aluna.getByLabel(/O que faria você usar mais/).fill("Avisar quando chegar vaga nova");
  await aluna.getByLabel(/como foi sua experiência/).fill("Montei meu portfólio em uma tarde e já mandei o link para um cliente.");
  await autorizar.check({ force: true });
  ok("escolha de assinatura aparece", await aluna.getByLabel("Com meu nome e curso").isVisible());
  await aluna.screenshot({ path: "testes/e2e/capturas/pesquisa-390.png", fullPage: true });
  await aluna.getByRole("button", { name: "Enviar respostas" }).click(); await aluna.waitForTimeout(1500);
  ok("agradece depois de enviar", await aluna.getByText("Obrigado! Sua resposta chegou na equipe.").isVisible());
  let r = (await estado()).db.pesquisas_satisfacao[0];
  ok("resposta gravada", r && r.nota === 5 && r.recomenda === 9 && r.facilidade === 4 && r.mais_ajudou === "Montar o portfólio" && r.autoriza_depoimento === true && r.assinatura === "nome", JSON.stringify(r));
  ok("tipo de conta vem da conta", r.tipo_conta === "colaborador");
  ok("mostra que ainda não foi publicado", await aluna.getByText("A equipe ainda não publicou.").isVisible());
  await aluna.goto(BASE + "/meu-perfil/"); await aluna.waitForTimeout(2000);
  ok("convite some depois de responder", (await aluna.getByText("Como está sendo o Fólium para você?").count()) === 0);
  await aluna.goto(BASE + "/feedback/"); await aluna.waitForTimeout(1500);
  ok("/feedback abre na aba Mensagem", await aluna.getByRole("tab", { name: /Mensagem/ }).getAttribute("aria-selected") === "true");
  ok("mensagem sem pergunta de nota repetida", (await aluna.getByText("De 1 a 5, quanto o Fólium").count()) === 0);
  await aluna.getByRole("button", { name: "Responder a pesquisa" }).click(); await aluna.waitForTimeout(800);
  ok("já respondida: não deixa responder de novo", await aluna.getByText("Você já respondeu a pesquisa deste mês.").isVisible());
  ok("sem erros de JS (aluna)", erros.length === 0, erros.join(" | "));

  // ---- Contratante no computador: responde sem autorizar
  const ctxC = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: "reduce" });
  await ctxC.addInitScript(TOUR);
  const emp = await ctxC.newPage();
  await entrar(emp, "empresa");
  await emp.goto(BASE + "/painel/"); await emp.waitForTimeout(1500);
  ok("convite no painel do contratante", await emp.getByText("Como está sendo o Fólium para você?").isVisible());
  await emp.getByRole("button", { name: "Agora não" }).click();
  ok("Agora não esconde o convite", (await emp.getByText("Como está sendo o Fólium para você?").count()) === 0);
  await emp.reload(); await emp.waitForTimeout(1500);
  ok("Agora não vale depois de recarregar", (await emp.getByText("Como está sendo o Fólium para você?").count()) === 0);
  await emp.goto(BASE + "/feedback/?aba=pesquisa"); await emp.waitForTimeout(1500);
  ok("pergunta de recomendação para contratante", await emp.getByText(/para outra empresa ou quem contrata/).isVisible());
  ok("opções de contratante", await emp.getByLabel("Encontrar talentos").isVisible());
  await emp.getByLabel(/3 Mais ou menos/).check({ force: true });
  await emp.getByLabel("6 de 10").check({ force: true });
  await emp.getByLabel(/como foi sua experiência/).fill("Bom, mas quero mais alunos de vídeo.");
  await emp.screenshot({ path: "testes/e2e/capturas/pesquisa-1366.png", fullPage: true });
  await emp.getByRole("button", { name: "Enviar respostas" }).click(); await emp.waitForTimeout(1500);
  r = (await estado()).db.pesquisas_satisfacao.find((x) => x.autor_id === "u-empresa");
  ok("contratante gravado sem autorização", r && r.tipo_conta === "contratante" && r.autoriza_depoimento === false && r.facilidade === null);

  // ---- Equipe: resumo, publica o depoimento autorizado; o não autorizado não tem botão
  const ctxE = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctxE.addInitScript(TOUR);
  const eq = await ctxE.newPage();
  await entrar(eq, "gi");
  await eq.goto(BASE + "/equipe/"); await eq.waitForTimeout(2000);
  await eq.getByRole("tab", { name: "Pesquisa de satisfação" }).click(); await eq.waitForTimeout(1200);
  const resumo = await eq.locator(".pesquisa-numeros").innerText();
  ok("resumo: 2 respostas", /Respostas\s*2/i.test(resumo), resumo.replace(/\n/g, " / "));
  ok("resumo: média 4,0", /4,0/.test(resumo));
  ok("resumo: NPS 0 (1 promotor, 1 detrator)", /NPS\)\s*0/.test(resumo));
  await eq.getByRole("button", { name: "Excluir" }).first().waitFor();
  ok("comentário não autorizado sem botão de publicar", (await eq.getByRole("button", { name: "Publicar na página inicial" }).count()) === 1);
  ok("painel da equipe sem rolagem lateral", await semRolagem(eq));
  await eq.screenshot({ path: "testes/e2e/capturas/pesquisa-equipe-390.png", fullPage: true });
  await eq.getByRole("button", { name: "Publicar na página inicial" }).click(); await eq.waitForTimeout(1200);
  ok("publicado", !!(await estado()).db.pesquisas_satisfacao.find((x) => x.autor_id === "u-aluna").publicado_em);

  // ---- Visitante vê o depoimento na página inicial
  const ctxV = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctxV.addInitScript(TOUR);
  const vis = await ctxV.newPage();
  await vis.goto(BASE + "/"); await vis.waitForTimeout(2500);
  ok("depoimento na página inicial", await vis.getByText("Montei meu portfólio em uma tarde").isVisible());
  ok("assinatura com nome e curso", await vis.getByText("Ana Souza, Design").isVisible());
  ok("comentário não autorizado fica fora", (await vis.getByText("quero mais alunos de vídeo").count()) === 0);
  ok("nada de nota ou contato na página", !/14991234567|ana@x\.com|9 de 10/.test(await vis.content()));

  // ---- Aluna retira a autorização: sai da página inicial
  await aluna.goto(BASE + "/feedback/?aba=pesquisa"); await aluna.waitForTimeout(1500);
  ok("aluna vê que está publicado", await aluna.getByText("Ele está na página inicial do Fólium.").isVisible());
  await aluna.getByRole("button", { name: "Retirar autorização" }).click(); await aluna.waitForTimeout(1200);
  ok("autorização retirada", await aluna.getByText("não é usado como depoimento").isVisible());
  r = (await estado()).db.pesquisas_satisfacao.find((x) => x.autor_id === "u-aluna");
  ok("banco: sem autorização e despublicado", r.autoriza_depoimento === false && r.publicado_em === null);
  await vis.reload(); await vis.waitForTimeout(2500);
  ok("depoimento some da página inicial", (await vis.getByText("Montei meu portfólio em uma tarde").count()) === 0);
  ok("seção some sem depoimentos", (await vis.getByRole("heading", { name: "Quem já usou" }).count()) === 0);
} catch (e) { ok("execução", false, e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
