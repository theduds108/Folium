// Novidades do app (01/12/2026): a equipe escreve no /equipe sem mexer em código, rascunho não aparece,
// cada tipo de conta vê só as suas, a página agrupa por dia, o selo "Novo" some depois de visto
// e novidade antiga (mais de 21 dias) não acende o selo.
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
const ctxNovo = async (browser) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" }); await c.addInitScript(TOUR); return c; };

(async () => { const browser = await chromium.launch(); try {
  await post("equipe", { id: "u-gi" });
  // Uma novidade antiga, já publicada: aparece no histórico, mas sem selo "Novo".
  await post("novidades", { id: "antiga", data: "2026-01-10", titulo: "Novidade bem antiga", texto: "Isto aconteceu faz tempo e não deve acender o selo.", para: "todos", link_href: null, link_rotulo: null, publicada: true, criado_em: "2026-01-10T00:00:00Z" });

  // ---- Equipe escreve
  const ctxE = await ctxNovo(browser);
  const eq = await ctxE.newPage();
  const erros = []; eq.on("pageerror", (e) => erros.push(e.message));
  await entrar(eq, "gi");
  await eq.goto(BASE + "/equipe/"); await eq.waitForTimeout(2000);
  await eq.getByRole("tab", { name: "Novidades do app" }).click(); await eq.waitForTimeout(800);
  ok("aba Novidades do app no painel", await eq.getByRole("button", { name: "Escrever novidade" }).isVisible());

  await eq.getByRole("button", { name: "Escrever novidade" }).click();
  await eq.getByLabel(/^Título/).fill("Teste só para alunos");
  await eq.getByLabel(/^Texto/).fill("Uma novidade escrita pela equipe, sem mexer em código.");
  await eq.getByLabel("Para quem").selectOption("colaborador");
  await eq.getByLabel("Link para (opcional)").selectOption("outra");
  await eq.getByLabel(/Endereço da página/).fill("https://site-estranho.com");
  await eq.getByLabel("Texto do link").fill("Abrir");
  ok("prévia mostra o título", await eq.locator(".novidade-previa h3", { hasText: "Teste só para alunos" }).isVisible());
  await eq.getByRole("button", { name: "Salvar e publicar" }).click(); await eq.waitForTimeout(600);
  ok("link de fora é recusado antes de salvar", !((await estado()).db.novidades || []).some((n) => n.titulo === "Teste só para alunos") && await eq.getByText(/precisa ser uma página do Fólium/).first().isVisible());
  await eq.getByLabel(/Endereço da página/).fill("/candidaturas/");
  await eq.getByRole("button", { name: "Salvar e publicar" }).click(); await eq.waitForTimeout(1200);

  await eq.getByRole("button", { name: "Escrever novidade" }).click();
  await eq.getByLabel(/^Título/).fill("Rascunho secreto");
  await eq.getByLabel(/^Texto/).fill("Isto ainda não pode aparecer para ninguém.");
  await eq.getByLabel(/^Publicar/).uncheck({ force: true });
  await eq.getByRole("button", { name: "Salvar rascunho" }).click(); await eq.waitForTimeout(1200);
  const db = (await estado()).db.novidades;
  ok("duas novidades novas no banco", db.length === 3, JSON.stringify(db.map((n) => [n.titulo, n.publicada])));
  ok("lista mostra publicada e rascunho", await eq.getByText("rascunho", { exact: true }).isVisible() && (await eq.getByText("publicada", { exact: true }).count()) >= 1);
  ok("painel sem rolagem lateral", await semRolagem(eq));
  await eq.screenshot({ path: "testes/e2e/capturas/novidades-equipe-390.png", fullPage: true });

  // ---- Aluna: vê a da equipe, não vê o rascunho, selo some depois de visto
  const ctxA = await ctxNovo(browser);
  const al = await ctxA.newPage(); al.on("pageerror", (e) => erros.push(e.message));
  await entrar(al, "ana");
  await al.goto(BASE + "/"); await al.waitForTimeout(2000);
  await al.locator(".menu-botao .menu-selo").waitFor({ timeout: 5000 }).catch(() => {});
  ok("aluna: selo no menu", await al.locator(".menu-botao .menu-selo").isVisible());
  await al.goto(BASE + "/novidades/"); await al.waitForTimeout(2000);
  ok("aluna: vê a novidade da equipe", await al.getByRole("heading", { name: "Teste só para alunos" }).isVisible());
  ok("aluna: com selo Novo e etiqueta Para alunos", await al.locator(".nv-item", { hasText: "Teste só para alunos" }).locator(".nv-selo").isVisible() && await al.locator(".nv-item", { hasText: "Teste só para alunos" }).locator(".nv-publico", { hasText: "Para alunos" }).isVisible());
  ok("aluna: link interno, mesma aba", (await al.getByRole("link", { name: "Abrir", exact: true }).getAttribute("href"))?.startsWith("/candidaturas") && !(await al.getByRole("link", { name: "Abrir", exact: true }).getAttribute("target")));
  ok("aluna: rascunho não aparece", (await al.getByText("Rascunho secreto").count()) === 0);
  ok("agrupado por dia", (await al.locator(".nv-dia").count()) >= 3 && await al.locator(".nv-dia-titulo").first().getByText(/Hoje/).isVisible());
  ok("antiga no histórico, sem selo", await al.getByText("Novidade bem antiga").isVisible() && (await al.locator(".nv-item", { hasText: "Novidade bem antiga" }).locator(".nv-selo").count()) === 0);
  await al.getByRole("button", { name: /Só as novas/ }).click(); await al.waitForTimeout(300);
  ok("filtro Só as novas esconde a antiga", (await al.getByText("Novidade bem antiga").count()) === 0 && await al.getByText("Teste só para alunos").isVisible());
  ok("página sem rolagem lateral", await semRolagem(al));
  await al.screenshot({ path: "testes/e2e/capturas/novidades-aluna-390.png", fullPage: true });
  await al.reload(); await al.waitForTimeout(2000);
  ok("aluna: depois de vista, sem selo no menu", (await al.locator(".menu-botao .menu-selo").count()) === 0);
  ok("aluna: em dia", await al.getByText(/Você está em dia/).isVisible());

  // ---- Equipe publica outra depois: volta a acender só ela
  await post("novidades", { id: "nova2", data: new Date().toISOString().slice(0, 10), titulo: "Mais uma para todos", texto: "Publicada depois que a aluna já tinha visto as outras.", para: "todos", link_href: null, link_rotulo: null, publicada: true, criado_em: new Date().toISOString() });
  const al2 = await ctxA.newPage();
  await al2.goto(BASE + "/novidades/"); await al2.waitForTimeout(2000);
  ok("só a nova ganha selo", (await al2.locator(".nv-selo").count()) === 1 && await al2.locator(".nv-item", { hasText: "Mais uma para todos" }).locator(".nv-selo").isVisible(), String(await al2.locator(".nv-selo").count()));

  // ---- Contratante e visitante não veem a de alunos
  const ctxC = await ctxNovo(browser);
  const ct = await ctxC.newPage(); ct.on("pageerror", (e) => erros.push(e.message));
  await entrar(ct, "empresa");
  await ct.goto(BASE + "/novidades/"); await ct.waitForTimeout(2000);
  ok("contratante: não vê a de alunos", (await ct.getByText("Teste só para alunos").count()) === 0 && await ct.getByText("Mais uma para todos").isVisible());
  ok("contratante: vê as de contratante", await ct.getByRole("heading", { name: "Talentos favoritos" }).isVisible());
  const ctxV = await ctxNovo(browser);
  const vi = await ctxV.newPage(); vi.on("pageerror", (e) => erros.push(e.message));
  await vi.goto(BASE + "/novidades/"); await vi.waitForTimeout(2000);
  ok("visitante: só as para todos", (await vi.getByText("Teste só para alunos").count()) === 0 && (await vi.getByRole("heading", { name: "Talentos favoritos" }).count()) === 0 && await vi.getByRole("heading", { name: "Mensagens dentro do Fólium" }).isVisible());
  ok("visitante: convite para entrar", await vi.getByText(/Entre na sua conta/).isVisible());
  await vi.setViewportSize({ width: 1366, height: 800 }); await vi.waitForTimeout(300);
  await vi.screenshot({ path: "testes/e2e/capturas/novidades-visitante-1366.png", fullPage: true });

  // ---- Equipe tira do site
  await eq.reload(); await eq.waitForTimeout(1500);
  await eq.getByRole("tab", { name: "Novidades do app" }).click(); await eq.waitForTimeout(800);
  await eq.locator("article", { hasText: "Teste só para alunos" }).getByRole("button", { name: "Tirar do site" }).click(); await eq.waitForTimeout(1200);
  ok("tirar do site volta a rascunho", (await estado()).db.novidades.find((n) => n.titulo === "Teste só para alunos").publicada === false);
  ok("sem erros de script", erros.length === 0, erros.join("|"));
} catch (e) { ok("sem exceção", false, e.message.split("\n")[0]); } finally { await browser.close(); console.log(out.join("\n")); if (out.some((l) => l.startsWith("FAIL"))) process.exit(1); } })();
