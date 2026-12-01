// Empresas parceiras (30/11/2026): a equipe cadastra, só as AUTORIZADAS aparecem na página inicial e em /parcerias,
// sem nenhuma autorizada a seção some, e desautorizar tira do site na hora.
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
  await post("equipe", { id: "u-gi" });

  // ---- Visitante, sem nenhuma empresa: a seção não existe
  const ctxV = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctxV.addInitScript(TOUR);
  const vis = await ctxV.newPage();
  const erros = []; vis.on("pageerror", (e) => erros.push(e.message));
  await vis.goto(BASE + "/"); await vis.waitForTimeout(2000);
  ok("sem empresas: início sem a seção", (await vis.getByRole("heading", { name: "Empresas parceiras" }).count()) === 0);
  await vis.goto(BASE + "/parcerias/"); await vis.waitForTimeout(2000);
  ok("sem empresas: /parcerias sem a seção", (await vis.getByRole("heading", { name: "Empresas parceiras do Fólium." }).count()) === 0);

  // ---- Equipe cadastra duas empresas: uma autorizada e uma não
  const ctxE = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctxE.addInitScript(TOUR);
  const eq = await ctxE.newPage();
  await entrar(eq, "gi");
  await eq.goto(BASE + "/equipe/"); await eq.waitForTimeout(2000);
  await eq.getByRole("tab", { name: "Empresas parceiras" }).click(); await eq.waitForTimeout(800);
  ok("aba mostra lista vazia", await eq.getByText("Nenhuma empresa cadastrada").isVisible());

  await eq.getByRole("button", { name: "Cadastrar empresa" }).click();
  await eq.getByLabel("Nome da empresa").fill("Agência Horizonte");
  await eq.getByLabel(/Depoimento, opcional/).fill("Contratamos duas alunas e o resultado superou o esperado.");
  await eq.getByLabel(/Quem assina o depoimento/).fill("Ana Souza, sócia");
  await eq.getByLabel(/A empresa autorizou/).check({ force: true });
  await eq.getByRole("button", { name: "Salvar", exact: true }).click(); await eq.waitForTimeout(600);
  ok("autorizar exige registro de como autorizou", (await estado()).db.empresas_parceiras?.length === undefined || (await estado()).db.empresas_parceiras.length === 0);
  await eq.getByLabel(/Como autorizou/).fill("E-mail de Ana Souza em 30/11/2026");
  await eq.getByRole("button", { name: "Salvar", exact: true }).click(); await eq.waitForTimeout(1200);

  await eq.getByRole("button", { name: "Cadastrar empresa" }).click();
  await eq.getByLabel("Nome da empresa").fill("Loja Ainda Sem Resposta");
  await eq.getByRole("button", { name: "Salvar", exact: true }).click(); await eq.waitForTimeout(1200);
  let db = (await estado()).db.empresas_parceiras;
  ok("duas empresas no banco", db.length === 2, JSON.stringify(db.map((x) => [x.nome, x.autorizado])));
  ok("autorizada guarda a data", !!db[0].autorizado_em && db[0].autorizacao_registro.includes("Ana Souza"));
  ok("não autorizada fica fora", db[1].autorizado === false && db[1].autorizado_em === null);
  ok("painel da equipe sem rolagem lateral", await semRolagem(eq));
  await eq.screenshot({ path: "testes/e2e/capturas/parceiras-equipe-390.png", fullPage: true });

  // ---- Visitante: só a autorizada aparece, com depoimento e assinatura
  await vis.goto(BASE + "/"); await vis.waitForTimeout(2500);
  ok("início mostra a empresa autorizada", await vis.getByRole("heading", { name: "Empresas parceiras" }).isVisible() && await vis.getByText("Agência Horizonte").first().isVisible());
  ok("depoimento e assinatura", await vis.getByText("Contratamos duas alunas").isVisible() && await vis.getByText(/Ana Souza, sócia/).isVisible());
  ok("não autorizada não aparece", (await vis.getByText("Loja Ainda Sem Resposta").count()) === 0);
  ok("registro da autorização não vaza", !/E-mail de Ana Souza em 30/.test(await vis.content()));
  ok("início sem rolagem lateral", await semRolagem(vis));
  await vis.screenshot({ path: "testes/e2e/capturas/parceiras-inicio-390.png" });
  await vis.goto(BASE + "/parcerias/"); await vis.waitForTimeout(2500);
  ok("/parcerias mostra a empresa", await vis.getByRole("heading", { name: "Empresas parceiras do Fólium." }).isVisible() && await vis.getByText("Contratamos duas alunas").isVisible());
  ok("/parcerias sem rolagem lateral", await semRolagem(vis));

  // ---- Equipe tira do site: some na hora; ordem e exclusão
  await eq.getByRole("button", { name: "Tirar do site" }).click(); await eq.waitForTimeout(1200);
  db = (await estado()).db.empresas_parceiras;
  ok("tirar do site desautoriza", db[0].autorizado === false && db[0].autorizado_em === null);
  await vis.goto(BASE + "/"); await vis.waitForTimeout(2500);
  ok("seção some de novo", (await vis.getByRole("heading", { name: "Empresas parceiras" }).count()) === 0);
  await eq.getByRole("button", { name: "Descer Agência Horizonte na ordem" }).click(); await eq.waitForTimeout(1200);
  db = (await estado()).db.empresas_parceiras;
  ok("ordem trocada", db.find((x) => x.nome === "Agência Horizonte").ordem > db.find((x) => x.nome === "Loja Ainda Sem Resposta").ordem);
  await eq.getByRole("button", { name: "Excluir", exact: true }).first().click();
  await eq.getByRole("button", { name: "Sim, excluir" }).click(); await eq.waitForTimeout(1200);
  ok("excluir remove", (await estado()).db.empresas_parceiras.length === 1);

  // ---- Aluna comum não escreve na tabela
  const r = await fetch(`${MOCK}/rest/v1/empresas_parceiras`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nome: "Falsa", autorizado: true }) });
  ok("sem login não grava", r.status === 403);
  ok("sem erros de JS", erros.length === 0, erros.join(" | "));
} catch (e) { ok("execução", false, e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
