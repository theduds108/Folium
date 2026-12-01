// Jornal (30/11/2026): a equipe escreve e publica uma matéria com autoria e prévia grátis,
// escolhe o talento da semana, e a conta grátis lê a prévia (e só ela) em /jornal.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } };
async function entrar(page, usuario) {
  await page.goto(BASE + "/entrar/");
  await page.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(2000);
}

(async () => { const browser = await chromium.launch(); try {
  await fetch(`${MOCK}/rest/v1/contas?id=eq.u-aluna`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ tour_visto_em: "2026-11-01T00:00:00Z" }) });
  await post("equipe", { id: "u-gi" });
  const perfil = (id, slug, nome) => post("perfis", { id, slug, nome, curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "a@x.com", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  await perfil("u-aluna", "ana-souza", "Ana Souza");

  // ---- Equipe no computador
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: "reduce" });
  await ctx.addInitScript(TOUR);
  const eq = await ctx.newPage(); const erros = []; eq.on("pageerror", (e) => erros.push(e.message));
  await entrar(eq, "gi");
  await eq.goto(BASE + "/equipe/"); await eq.waitForTimeout(2000);
  await eq.getByRole("tab", { name: "Jornal" }).click(); await eq.waitForTimeout(800);
  await eq.getByRole("button", { name: "Escrever matéria" }).click();
  await eq.getByLabel("Título").fill("Como montar um portfólio em uma tarde");
  await eq.getByLabel(/Linha fina/).fill("Cinco passos simples.");
  await eq.getByLabel(/^Texto/).fill("Primeiro parágrafo.\n\nSegundo parágrafo.");
  await eq.getByLabel("Autoria (nome)").fill("Giovana");
  await eq.getByLabel("Curso de quem assina").fill("Jornalismo");
  await eq.getByLabel(/Prévia grátis/).check();
  await eq.getByRole("button", { name: "Salvar rascunho" }).click(); await eq.waitForTimeout(1000);
  let m = (await estado()).db.jornal_materias?.[0];
  ok("rascunho gravado com autoria e prévia", m && m.publicada === false && m.autor === "Giovana" && m.autor_curso === "Jornalismo" && m.previa === true, JSON.stringify(m));
  ok("lista mostra rascunho", await eq.getByText("rascunho", { exact: true }).first().isVisible());
  await eq.getByRole("button", { name: "Editar" }).click();
  await eq.getByRole("button", { name: "Publicar" }).click(); await eq.waitForTimeout(1000);
  m = (await estado()).db.jornal_materias?.[0];
  ok("publicada", m && m.publicada === true && !!m.publicada_em);
  await eq.getByLabel("Talento / perfil da semana").selectOption("ana-souza");
  await eq.getByRole("button", { name: "Salvar talento" }).click(); await eq.waitForTimeout(1000);
  const d = (await estado()).db.jornal_destaques?.[0];
  ok("destaque do talento gravado", d && d.tipo === "talento" && d.ref === "ana-souza", JSON.stringify(d));
  ok("sem erros de JS (equipe)", erros.length === 0, erros.join(" | "));

  // ---- Aluna (conta grátis) no celular
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctxA.addInitScript(TOUR);
  const al = await ctxA.newPage(); const e2 = []; al.on("pageerror", (e) => e2.push(e.message));
  await entrar(al, "ana");
  await al.goto(BASE + "/jornal/"); await al.waitForTimeout(2500);
  ok("conta grátis lê a prévia", await al.getByRole("heading", { name: "Como montar um portfólio em uma tarde" }).isVisible());
  ok("com assinatura", await al.getByText("Por Giovana, Jornalismo").isVisible());
  ok("texto aberto", await al.getByText("Segundo parágrafo.").isVisible());
  ok("trava Premium continua", await al.getByText("Leia a edição inteira").isVisible());
  ok("sem rolagem lateral", await al.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  ok("sem erros de JS (aluna)", e2.length === 0, e2.join(" | "));
} catch (e) { out.push("FAIL exceção " + e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
