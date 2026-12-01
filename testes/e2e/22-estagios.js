// Gestão de estágio (30/11/2026): empresa registra, regras da lei barram no formulário, aluno aceita,
// modelo de termo sem CPF/RG, assinaturas marcadas, horas por semana com confirmação e encerramento.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const patch = (t, q, b) => fetch(`${MOCK}/rest/v1/${t}?${q}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) localStorage.setItem("folium-tour-visto-" + t, "1"); };
const semRolagem = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
async function entrar(page, usuario) {
  await page.goto(BASE + "/entrar/");
  await page.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(2000);
}

(async () => { const browser = await chromium.launch(); try {
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: [], habilidades: [], valor_referencia: "", whatsapp: "", email_contato: "", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  const ACEITE = { termos_aceitos_em: "2026-11-12T00:00:00Z", termos_versao: "2026-11-12", suspensa_ate: null };
  await patch("contas", "id=eq.u-aluna", ACEITE);
  await patch("contas", "id=eq.u-empresa", { ...ACEITE, aprovada_em: "2026-11-01T00:00:00Z" });

  // ---- Empresa registra o estágio pelo portfólio (celular)
  const ctxE = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctxE.addInitScript(TOUR);
  const emp = await ctxE.newPage(); const erros = []; emp.on("pageerror", (e) => erros.push(e.message));
  await entrar(emp, "empresa");
  await emp.goto(BASE + "/perfil/?u=ana-souza"); await emp.waitForTimeout(2000);
  await emp.getByRole("button", { name: "Registrar um estágio" }).click(); await emp.waitForTimeout(500);
  ok("formulário avisa que o Fólium não emite contrato", await emp.getByText(/não emite contrato/).first().isVisible());
  await emp.getByLabel("Área do estágio").fill("Comunicação e redes sociais");
  await emp.getByLabel("Atividades", { exact: true }).fill("Criar posts, ajudar na pauta e acompanhar métricas.");
  await emp.getByLabel("Faculdade", { exact: true }).fill("UNISAGRADO");
  await emp.getByLabel(/Supervisor/).fill("Maria Lima");
  await emp.getByLabel("Horas por semana (até 30)").fill("35");
  await emp.getByLabel("Início", { exact: true }).fill(dia(-10));
  await emp.getByLabel(/Fim/).fill(dia(300));
  await emp.getByLabel(/Bolsa/).fill("800");
  await emp.getByLabel(/Auxílio-transporte/).fill("R$ 200");
  await emp.getByLabel(/seguro contra acidentes/).check();
  await emp.getByRole("button", { name: "Registrar estágio" }).click(); await emp.waitForTimeout(600);
  ok("mais de 30 h por semana é barrado", await emp.getByText(/no máximo 30 horas por semana/).isVisible() && !(await estado()).db.estagios?.length);
  await emp.getByLabel("Horas por semana (até 30)").fill("20");
  await emp.getByLabel(/Fim/).fill(dia(900));
  await emp.getByRole("button", { name: "Registrar estágio" }).click(); await emp.waitForTimeout(600);
  ok("mais de 2 anos é barrado", await emp.getByText(/no máximo 2 anos/).isVisible());
  await emp.getByLabel(/Fim/).fill(dia(300));
  await emp.getByLabel(/seguro contra acidentes/).uncheck();
  await emp.getByRole("button", { name: "Registrar estágio" }).click(); await emp.waitForTimeout(600);
  ok("sem seguro é barrado", await emp.getByText(/seguro contra acidentes pessoais/).first().isVisible());
  await emp.getByLabel(/seguro contra acidentes/).check();
  await emp.getByRole("button", { name: "Registrar estágio" }).click(); await emp.waitForTimeout(1200);
  const est = (await estado()).db.estagios?.[0];
  ok("estágio registrado como proposto, sem CPF/RG", est?.status === "proposto" && est?.horas_semana === 20 && !/cpf|rg/i.test(Object.keys(est).join(",")), JSON.stringify(est || {}).slice(0, 80));
  ok("link para /estagios na mesma aba", (await emp.getByRole("link", { name: "Estágios" }).first().getAttribute("target")) === null);
  ok("sem rolagem lateral (celular, formulário)", await semRolagem(emp));
  await emp.screenshot({ path: "testes/e2e/capturas/21-estagio-formulario-celular.png" });

  // ---- Aluna confere e aceita
  const ctxA = await browser.newContext({ viewport: { width: 1366, height: 800 } });
  await ctxA.addInitScript(TOUR);
  const aluna = await ctxA.newPage(); aluna.on("pageerror", (e) => erros.push(e.message));
  await entrar(aluna, "ana");
  await aluna.goto(BASE + "/estagios/"); await aluna.waitForTimeout(1800);
  ok("aluna vê o aviso de que o termo oficial é da faculdade", await aluna.getByText(/termo oficial é assinado com a sua faculdade/).isVisible());
  ok("aluna vê o estágio esperando", await aluna.getByText("Esperando o aluno").first().isVisible());
  await aluna.getByRole("button", { name: "Confirmo que os dados estão certos" }).click(); await aluna.waitForTimeout(1200);
  ok("estágio em andamento", (await estado()).db.estagios[0].status === "aceito" && await aluna.getByText("Estágio em andamento").first().isVisible());

  // ---- Modelo de termo e assinaturas marcadas
  await aluna.getByRole("button", { name: "Ver modelo de termo" }).click(); await aluna.waitForTimeout(400);
  const termo = await aluna.locator(".termo-estagio").innerText();
  ok("termo modelo com espaços em branco para CPF/RG/CNPJ", /CPF ____/.test(termo) && /RG ____/.test(termo) && /CNPJ\/CPF ____/.test(termo) && /MODELO sem valor jurídico/.test(termo));
  ok("termo traz atividades, supervisor e jornada", /Maria Lima/.test(termo) && /20 horas por semana/.test(termo) && /Comunicação e redes sociais/.test(termo));
  await aluna.screenshot({ path: "testes/e2e/capturas/21-estagio-termo-computador.png" });
  await aluna.getByRole("button", { name: "Marquei: eu assinei o termo" }).click(); await aluna.waitForTimeout(900);
  ok("assinatura da aluna marcada", !!(await estado()).db.estagios[0].termo_aluno_em && await aluna.getByText(/marcou que assinou/).first().isVisible());
  await aluna.getByRole("button", { name: "Marquei: a faculdade assinou" }).click(); await aluna.waitForTimeout(900);
  ok("assinatura da faculdade marcada", !!(await estado()).db.estagios[0].termo_instituicao_em);

  // ---- Horas por semana
  await aluna.getByLabel(/Horas na semana/).fill("18");
  await aluna.getByRole("button", { name: "Anotar horas" }).click(); await aluna.waitForTimeout(1000);
  ok("horas anotadas", (await estado()).db.estagio_horas?.[0]?.horas === 18 && await aluna.getByText("Não confirmada").first().isVisible());
  await aluna.getByLabel(/Horas na semana/).fill("10");
  await aluna.getByRole("button", { name: "Anotar horas" }).click(); await aluna.waitForTimeout(800);
  ok("mesma semana duas vezes é recusada", await aluna.getByText(/já foi anotada/).first().isVisible());

  // ---- Empresa vê as assinaturas, confirma as horas, marca relatório e encerra
  await emp.goto(BASE + "/estagios/"); await emp.waitForTimeout(1800);
  ok("empresa vê a assinatura da aluna", await emp.getByText(/marcou que assinou/).first().isVisible());
  ok("empresa vê aviso de semana esperando confirmação", await emp.getByText(/esperando sua confirmação/).isVisible());
  await emp.getByRole("button", { name: "Confirmar", exact: true }).click(); await emp.waitForTimeout(900);
  ok("horas confirmadas pela empresa", !!(await estado()).db.estagio_horas[0].confirmado_em);
  await emp.getByRole("button", { name: "Marquei: eu assinei o termo" }).click(); await emp.waitForTimeout(700);
  await emp.getByRole("button", { name: "Enviei o relatório à faculdade" }).click(); await emp.waitForTimeout(700);
  const e2 = (await estado()).db.estagios[0];
  ok("empresa assinou e marcou o relatório", !!e2.termo_empresa_em && !!e2.relatorio_em);
  ok("sem rolagem lateral (celular, lista)", await semRolagem(emp));
  await emp.screenshot({ path: "testes/e2e/capturas/21-estagio-lista-celular.png" });
  ok("aluna não vê botão de relatório", (await aluna.reload(), await aluna.waitForTimeout(1500), await aluna.getByRole("button", { name: "Enviei o relatório à faculdade" }).count()) === 0);
  await emp.getByRole("button", { name: "Encerrar o estágio" }).click(); await emp.waitForTimeout(900);
  ok("estágio encerrado", (await estado()).db.estagios[0].status === "encerrado");

  ok("sem erros de JavaScript", erros.length === 0, erros.join(" | ").slice(0, 120));
} catch (e) { ok("teste terminou sem exceção", false, e.message.split("\n")[0]); } finally { await browser.close(); console.log(out.join("\n")); process.exit(out.some((l) => l.startsWith("FAIL")) ? 1 : 0); } })();
