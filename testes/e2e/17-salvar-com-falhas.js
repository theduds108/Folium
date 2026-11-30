// Salvar portfólio com falhas passageiras (30/11/2026): login vencido no servidor, internet caindo
// sem resposta, resposta perdida depois de gravar e login encerrado de vez.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
const erroNaTela = (page) => page.locator(".erro").allTextContents().then((l) => l.join("/"));

(async () => { const browser = await chromium.launch(); try {
  await fetch(`${MOCK}/rest/v1/contas?id=eq.u-aluna`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ tour_visto_em: "2026-11-01T00:00:00Z" }) });
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: [], habilidades: [], valor_referencia: "", whatsapp: "(14) 99123-4567", email_contato: "", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [] });
  await post("trabalhos", [{ id: "t1", perfil_id: "u-aluna", titulo: "Logo café", tipo: "Identidade visual", descricao: "", ordem: 0, galeria: [] }]);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
  const page = await ctx.newPage();
  const errosJs = []; page.on("pageerror", (e) => errosJs.push(e.message));
  await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill("ana"); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/meu-perfil/**"); await page.waitForTimeout(2000);
  const nome = page.locator("input[placeholder='Como quer aparecer']");
  const salvar = page.locator(".barra-salvar button[type=submit]");

  // 1. Login vencido no servidor (o navegador ainda acha que vale): renova sozinho e salva.
  await fetch(MOCK + "/__expirar");
  await nome.fill("Ana Souza 1");
  await salvar.click(); await page.waitForTimeout(3500);
  let st = await estado();
  ok("login vencido: renova e salva sem erro", st.db.perfis[0].nome === "Ana Souza 1" && (await erroNaTela(page)) === "", await erroNaTela(page));
  ok("login vencido: mostra Portfólio salvo", await page.getByText("Portfólio salvo").isVisible());

  // 2. Servidor demora demais (504) na gravação do perfil: tenta de novo e salva.
  // (Conexão derrubada o Chrome às vezes repete sozinho; o 504 chega sempre ao site.)
  await fetch(MOCK + "/__cair?t=504:PATCH:perfis&n=1");
  await nome.fill("Ana Souza 2");
  await fetch(MOCK + "/__log");
  await salvar.click();
  const rotulos = new Set();
  for (let i = 0; i < 30; i++) { rotulos.add(await salvar.textContent()); await page.waitForTimeout(100); }
  const textoBotao = [...rotulos].join(" / ");
  await page.waitForTimeout(1000);
  st = await estado();
  ok("servidor demorou: avisa que está tentando de novo", /tentando de novo/.test(textoBotao), textoBotao);
  ok("servidor demorou: salva na nova tentativa", st.db.perfis[0].nome === "Ana Souza 2" && (await erroNaTela(page)) === "", await erroNaTela(page));

  // 3. Trabalho novo gravado, mas a resposta se perde: a nova tentativa não duplica o trabalho.
  await page.getByRole("button", { name: /Sua obra/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  const addTrab = page.getByRole("button", { name: /Adicionar trabalho/ }).first();
  let temNovo = false;
  if (await addTrab.count()) {
    await addTrab.click(); await page.waitForTimeout(300);
    const titulos = page.locator("input[placeholder='Título do trabalho']");
    await titulos.last().fill("Cartaz festival");
    temNovo = true;
  }
  await fetch(MOCK + "/__cair?t=depois:rpc:salvar_trabalhos&n=1");
  await salvar.click(); await page.waitForTimeout(4500);
  st = await estado();
  const cartazes = st.db.trabalhos.filter((t) => t.titulo === "Cartaz festival").length;
  ok("resposta perdida: trabalho novo não duplica", !temNovo || cartazes === 1, `cartazes=${cartazes} total=${st.db.trabalhos.length}`);
  ok("resposta perdida: termina salvo, sem erro", (await erroNaTela(page)) === "", await erroNaTela(page));
  // Salvar de novo mantém o mesmo id (o editor guardou o id certo).
  await salvar.click(); await page.waitForTimeout(2500);
  st = await estado();
  ok("salvar de novo não duplica", st.db.trabalhos.filter((t) => t.titulo === "Cartaz festival").length === (temNovo ? 1 : 0) && st.db.trabalhos.some((t) => t.id === "t1"), String(st.db.trabalhos.length));

  // 4. Internet fora o tempo todo: mensagem clara, nada se perde.
  await fetch(MOCK + "/__cair?t=PATCH:perfis&n=9");
  await page.getByRole("button", { name: /Você/ }).first().click().catch(() => {});
  await page.waitForTimeout(400);
  await nome.fill("Ana Souza 4");
  await salvar.click(); await page.waitForTimeout(6000);
  const msgRede = await erroNaTela(page);
  ok("sem internet: mensagem clara em português", /conexão caiu/i.test(msgRede) && !/TypeError|fetch|Load failed/.test(msgRede), msgRede);
  ok("sem internet: botão volta a funcionar", await page.getByRole("button", { name: "Salvar portfólio" }).isEnabled());
  ok("sem internet: rascunho guardado no aparelho", await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("folium-autosave-perfil") && localStorage.getItem(k).includes("Ana Souza 4"))));
  await fetch(MOCK + "/__cair?t=PATCH:perfis&n=0");
  await page.screenshot({ path: __dirname + "/capturas/salvar-sem-internet-390.png", fullPage: false });

  // 5. Login encerrado de vez (renovação recusada): pede para entrar de novo, sem erro técnico.
  await fetch(MOCK + "/__expirar?tudo=1");
  await nome.fill("Ana Souza 5");
  await salvar.click().catch(() => {}); await page.waitForTimeout(4000);
  const corpo = await page.locator("main, body").first().innerText();
  out.push("INFO login encerrado: erro=" + (await erroNaTela(page)) + " sessão=" + (await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("auth-token")).join(","))));
  await page.screenshot({ path: __dirname + "/capturas/salvar-login-encerrado-390.png" });
  ok("login encerrado: pede para entrar de novo", /Entre para montar seu portfólio/i.test(corpo), corpo.slice(0, 160).replace(/\n/g, " | "));
  ok("login encerrado: avisa que o preenchimento ficou guardado", /ficou guardado neste aparelho/.test(corpo));
  ok("login encerrado: sem texto técnico", !/JWT|PGRST|row-level|permission denied/i.test(corpo));
  await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill("ana"); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/meu-perfil/**"); await page.waitForTimeout(2500);
  ok("depois de entrar de novo: o que foi preenchido volta", (await nome.inputValue()) === "Ana Souza 5", await nome.inputValue());
  await page.getByRole("button", { name: "Salvar portfólio" }).click(); await page.waitForTimeout(2500);
  st = await estado();
  ok("depois de entrar de novo: salva", st.db.perfis[0].nome === "Ana Souza 5");
  ok("sem erros de JavaScript", errosJs.length === 0, errosJs.join(" | "));
  await ctx.close();
} catch (e) { out.push("ERRO " + e.message.split("\n")[0]); } await browser.close(); console.log(out.join("\n")); })();
