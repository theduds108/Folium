// Mensagens entre contratante e aluno (30/11/2026): só contratante aprovado começa, aluno responde,
// aviso de mensagem nova, limite de 3 antes da resposta, bloqueio, denúncia com trecho e contratante em análise.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const patch = (t, q, b) => fetch(`${MOCK}/rest/v1/${t}?${q}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) localStorage.setItem("folium-tour-visto-" + t, "1"); };
const msg = (page, t) => page.locator(".balao-texto", { hasText: t });
const semRolagem = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function entrar(page, usuario) {
  await page.goto(BASE + "/entrar/");
  await page.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(2000);
}
async function escolher(page, rotulo, opcao) {
  await page.getByRole("button", { name: new RegExp(`^${rotulo}:`) }).click();
  await page.getByRole("option", { name: opcao }).click();
}

(async () => { const browser = await chromium.launch(); try {
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: [], habilidades: [], valor_referencia: "", whatsapp: "", email_contato: "", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  const ACEITE = { termos_aceitos_em: "2026-11-12T00:00:00Z", termos_versao: "2026-11-12", suspensa_ate: null };
  await patch("contas", "id=eq.u-aluna", ACEITE);
  await patch("contas", "id=eq.u-empresa", { ...ACEITE, aprovada_em: "2026-11-01T00:00:00Z" });

  // ---- Contratante aprovada: manda a primeira mensagem pelo portfólio (celular)
  const ctxE = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctxE.addInitScript(TOUR);
  const emp = await ctxE.newPage(); const erros = []; emp.on("pageerror", (e) => erros.push(e.message));
  await entrar(emp, "empresa");
  await emp.goto(BASE + "/perfil/?u=ana-souza"); await emp.waitForTimeout(2000);
  await emp.getByRole("button", { name: "Enviar mensagem" }).first().click();
  await emp.getByLabel(/Mensagem para Ana/).fill("Oi Ana, vi seu portfólio e gostei do trabalho de logo.");
  await emp.getByRole("button", { name: "Enviar mensagem" }).last().click(); await emp.waitForTimeout(1200);
  ok("primeira mensagem enviada com link para a conversa", await emp.getByRole("link", { name: "Abrir a conversa" }).isVisible());
  await emp.getByRole("link", { name: "Abrir a conversa" }).click(); await emp.waitForTimeout(1500);
  ok("conversa abre na mesma aba", emp.url().includes("/mensagens/?c="));
  ok("mensagem aparece como minha", await msg(emp, "vi seu portfólio").isVisible());
  ok("sem rolagem lateral (celular)", await semRolagem(emp));
  await emp.screenshot({ path: "testes/e2e/capturas/20-mensagens-contratante-celular.png" });

  // ---- Limite: 3 mensagens antes da resposta
  for (const t of ["Segunda mensagem", "Terceira mensagem"]) { await emp.getByPlaceholder("Escreva sua mensagem").fill(t); await emp.getByRole("button", { name: "Enviar", exact: true }).click(); await emp.waitForTimeout(900); }
  ok("depois de 3 mensagens, espera a resposta", await emp.getByText(/Você já mandou 3 mensagens/).isVisible() && (await emp.getByPlaceholder("Escreva sua mensagem").count()) === 0);

  // ---- Aluna: vê o aviso, abre, responde
  const ctxA = await browser.newContext({ viewport: { width: 1366, height: 800 } });
  await ctxA.addInitScript(TOUR);
  const aluna = await ctxA.newPage(); aluna.on("pageerror", (e) => erros.push(e.message));
  await entrar(aluna, "ana");
  ok("aviso de 3 mensagens novas no cabeçalho", await aluna.getByLabel("3 mensagens novas").first().isVisible());
  await aluna.goto(BASE + "/mensagens/"); await aluna.waitForTimeout(1800);
  ok("lista mostra Empresa X com mensagens novas", await aluna.getByText("Empresa X").first().isVisible());
  await aluna.getByRole("button", { name: /Empresa X/ }).first().click(); await aluna.waitForTimeout(1200);
  ok("aluna lê as 3 mensagens", await msg(aluna, "Terceira mensagem").isVisible());
  ok("aluna não vê e-mail nem telefone na conversa", (await aluna.locator(".conversa").innerText()).search(/@|\(\d\d\)/) === -1);
  await aluna.getByPlaceholder("Escreva sua mensagem").fill("Oi! Obrigada, pode contar o que precisa?");
  await aluna.getByRole("button", { name: "Enviar", exact: true }).click(); await aluna.waitForTimeout(1000);
  ok("aluna respondeu", await msg(aluna, "pode contar o que precisa").isVisible());
  await aluna.screenshot({ path: "testes/e2e/capturas/20-mensagens-aluna-computador.png" });
  await aluna.goto(BASE + "/combinados/"); await aluna.waitForTimeout(1500);
  ok("aviso some depois de ler", (await aluna.getByLabel(/mensagens? novas?/).count()) === 0);

  // ---- Contratante: com a resposta, pode continuar
  await emp.reload(); await emp.waitForTimeout(1800);
  ok("contratante vê a resposta e volta a poder escrever", await msg(emp, "pode contar o que precisa").isVisible() && await emp.getByPlaceholder("Escreva sua mensagem").isVisible());

  // ---- Aluna denuncia a conversa
  await aluna.goto(BASE + "/mensagens/?c=cv1"); await aluna.waitForTimeout(1800);
  await aluna.getByRole("button", { name: "Denunciar" }).first().click(); await aluna.waitForTimeout(400);
  const j = aluna.locator("dialog[open]");
  await escolher(j, "Motivo da denúncia", "Insistiu depois que eu disse não");
  await j.getByLabel("O que aconteceu?").fill("Pediu meu telefone e insistiu depois de eu recusar.");
  await j.getByLabel(/Tudo o que contei é verdade/).check();
  await j.getByRole("button", { name: "Enviar denúncia" }).click(); await aluna.waitForTimeout(1200);
  const oc = (await estado()).db.ocorrencias.at(-1);
  ok("denúncia nasce da conversa e leva o trecho", oc && oc.origem === "conversa" && oc.alvo_id === "u-empresa" && oc.trecho_conversa.length === 4);
  await aluna.keyboard.press("Escape");

  // ---- Aluna bloqueia: ninguém escreve mais
  aluna.on("dialog", (d) => d.accept());
  await aluna.getByRole("button", { name: "Bloquear" }).click(); await aluna.waitForTimeout(1200);
  ok("aluna vê aviso de bloqueio", await aluna.getByText(/Você bloqueou/).isVisible());
  await emp.reload(); await emp.waitForTimeout(1800);
  ok("contratante não consegue mais escrever", await emp.getByText(/não está disponível/).isVisible() && (await emp.getByPlaceholder("Escreva sua mensagem").count()) === 0);
  await emp.goto(BASE + "/perfil/?u=ana-souza"); await emp.waitForTimeout(1800);
  await emp.getByRole("button", { name: "Enviar mensagem" }).first().click();
  await emp.getByLabel(/Mensagem para Ana/).fill("Posso falar de novo?");
  await emp.getByRole("button", { name: "Enviar mensagem" }).last().click(); await emp.waitForTimeout(1000);
  ok("nova tentativa de falar com quem bloqueou é barrada", await emp.getByText("Essa conversa não está disponível.").isVisible());
  await aluna.getByRole("button", { name: "Desbloquear" }).click(); await aluna.waitForTimeout(1000);
  ok("desbloquear libera de novo", await aluna.getByPlaceholder("Escreva sua mensagem").isVisible());

  // ---- Contratante em análise não começa conversa
  await patch("contas", "id=eq.u-empresa", { aprovada_em: null });
  await emp.goto(BASE + "/perfil/?u=ana-souza"); await emp.waitForTimeout(1800);
  ok("contratante em análise não vê o botão de mensagem", (await emp.getByRole("button", { name: "Enviar mensagem" }).count()) === 0);

  await aluna.goto(BASE + "/talentos/"); await aluna.waitForTimeout(1500);
  ok("sem erros de JS", erros.length === 0, erros.join(" | "));
  console.log(out.join("\n"));
} catch (e) { console.log(out.join("\n")); console.log("FAIL erro no teste", e.message); process.exitCode = 1; } finally { await browser.close(); } })();
