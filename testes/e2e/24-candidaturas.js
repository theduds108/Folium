// Candidatura com um clique e status (01/12/2026): aluno se candidata, empresa vê e muda o status, aluno acompanha.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } };
async function entrar(p, usuario) {
  await p.goto(BASE + "/entrar/");
  await p.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await p.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await p.getByRole("button", { name: "Entrar", exact: true }).click(); await p.waitForTimeout(2200);
}
const bolinhaMenu = async (p) => { await p.getByRole("button", { name: /Menu/ }).click(); await p.waitForTimeout(400); const n = await p.locator(".menu-link", { hasText: "Minhas candidaturas" }).locator(".selo-novas").count(); await p.getByRole("button", { name: "Fechar o menu" }).click(); await p.waitForTimeout(300); return n; };
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
(async () => { const browser = await chromium.launch(); try {
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "a@x.com", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  await post("oportunidades", [{ id: "v1", titulo: "Logo para padaria", empresa: "Empresa X", tipo: "Freela", servico: "Identidade visual", cidade: "Bauru, SP", orcamento: "R$ 300", prazo: "", descricao: "Logo", contato: "(14) 99999-0000", status: "aprovada", destaque: false, autor_id: "u-empresa", criada_em: new Date().toISOString() }]);
  for (const [nome, vp] of [["celular", { width: 390, height: 844 }], ["computador", { width: 1366, height: 800 }]]) {
    await fetch(MOCK + "/rest/v1/interesses?oportunidade_id=eq.v1", { method: "DELETE" });
    const opts = { viewport: vp, isMobile: nome === "celular", hasTouch: nome === "celular", reducedMotion: "reduce" };
    const ca = await browser.newContext(opts); await ca.addInitScript(TOUR);
    const aluna = await ca.newPage(); const erros = []; aluna.on("pageerror", (e) => erros.push(e.message));
    await entrar(aluna, "ana");
    await aluna.goto(BASE + "/oportunidades/"); await aluna.waitForTimeout(2000);
    await aluna.getByRole("button", { name: "Candidatar-me com um clique" }).first().click(); await aluna.waitForTimeout(1200);
    const e1 = await estado();
    ok(`${nome}: um clique grava a candidatura`, e1.db.interesses.some((i) => i.oportunidade_id === "v1" && i.perfil_id === "u-aluna"));
    ok(`${nome}: mostra "Candidatura enviada" e o link para acompanhar`, await aluna.getByText("Candidatura enviada").first().isVisible() && await aluna.getByRole("link", { name: "Acompanhar minhas candidaturas" }).first().isVisible());
    await aluna.getByRole("link", { name: "Acompanhar minhas candidaturas" }).first().click(); await aluna.waitForTimeout(1500);
    ok(`${nome}: link abre na mesma aba`, aluna.url().includes("/candidaturas") && aluna.context().pages().length === 1, aluna.url());
    ok(`${nome}: lista mostra a vaga como Enviada`, await aluna.getByText("Logo para padaria").isVisible() && await aluna.locator(".candidatura .status-cand-enviada").isVisible());
    ok(`${nome}: sem rolagem lateral (aluno)`, await semRolagem(aluna));
    // empresa
    const cc = await browser.newContext(opts); await cc.addInitScript(TOUR);
    const emp = await cc.newPage(); emp.on("pageerror", (e) => erros.push(e.message));
    await entrar(emp, "empresa");
    await emp.goto(BASE + "/painel/"); await emp.waitForTimeout(2000);
    ok(`${nome}: painel mostra 1 candidato`, await emp.getByText("1 candidato", { exact: false }).first().isVisible());
    await emp.getByRole("button", { name: "Ver 1 candidato" }).click(); await emp.waitForTimeout(1200);
    ok(`${nome}: empresa vê Ana Souza e abrir marca como vista`, await emp.getByText("Ana Souza").isVisible() && (await estado()).db.interesses[0].status === "vista");
    ok(`${nome}: sem rolagem lateral (empresa)`, await semRolagem(emp));
    await emp.getByRole("button", { name: "Colocar em processo" }).click(); await emp.waitForTimeout(900);
    ok(`${nome}: em processo gravado`, (await estado()).db.interesses[0].status === "em_processo");
    // aluna vê a novidade
    await aluna.goto(BASE + "/oportunidades/"); await aluna.waitForTimeout(2000);
    ok(`${nome}: aluna recebe bolinha de novidade`, (await bolinhaMenu(aluna)) > 0);
    await aluna.goto(BASE + "/candidaturas/"); await aluna.waitForTimeout(1500);
    ok(`${nome}: aluna vê "Em processo"`, await aluna.locator(".candidatura .status-cand-em_processo").isVisible());
    await aluna.goto(BASE + "/oportunidades/"); await aluna.waitForTimeout(1500);
    ok(`${nome}: bolinha some depois de ver`, (await bolinhaMenu(aluna)) === 0);
    // encerrar com motivo pronto
    await emp.getByText("Encerrar…").click();
    await emp.getByRole("button", { name: "Encerrada: escolhido para a vaga" }).click(); await emp.waitForTimeout(900);
    const fim = (await estado()).db.interesses[0];
    ok(`${nome}: encerrada como selecionada`, fim.status === "encerrada" && fim.resultado === "selecionada");
    await aluna.goto(BASE + "/candidaturas/"); await aluna.waitForTimeout(1500);
    ok(`${nome}: aluna lê que foi escolhida`, await aluna.getByText("Você foi escolhido para a vaga").isVisible());
    // aluno não muda o próprio status pelo navegador? (banco real nega; aqui só conferimos que a tela não oferece)
    ok(`${nome}: aluna não vê botões de status`, (await aluna.getByRole("button", { name: /Colocar em processo|Encerrar/ }).count()) === 0);
    ok(`${nome}: sem erros de JS`, erros.length === 0, erros.join("|"));
    await aluna.screenshot({ path: __dirname + `/capturas/candidaturas-${nome}.png`, fullPage: true });
    await ca.close(); await cc.close();
  }
} catch (e) { out.push("ERRO " + e.message.split("\n")[0]); } await browser.close(); console.log(out.join("\n")); })();
