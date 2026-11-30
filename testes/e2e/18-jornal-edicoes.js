// Jornal, parte 2 (30/11/2026): edições anteriores, página própria da matéria, selo "Nova" no menu
// e checagem de acessibilidade (axe-core, se estiver instalado em /tmp/axe).
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const patch = (t, q, b) => fetch(`${MOCK}/rest/v1/${t}?${q}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } };
async function entrar(page, usuario) {
  await page.goto(BASE + "/entrar/");
  await page.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(2000);
}
const AXE = "/tmp/axe/node_modules/axe-core/axe.min.js";

(async () => { const browser = await chromium.launch(); try {
  await patch("contas", "id=eq.u-aluna", { plano: "premium", tour_visto_em: "2026-11-01T00:00:00Z" });
  const base = { publico: "todos", editoria: "Carreira", linha_fina: "Resumo.", autor: "Lauren", autor_curso: "Jornalismo", imagem_url: null, imagem_alt: "", previa: true, publicada: true };
  await post("jornal_materias", { ...base, id: "m-antiga", titulo: "Matéria da primeira semana", texto: "Texto antigo um.\n\nTexto antigo dois.", publicada_em: "2026-11-04T12:00:00Z" });
  await post("jornal_materias", { ...base, id: "m-nova", titulo: "Matéria desta semana", texto: "Texto novo.", publicada_em: new Date().toISOString() });

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctx.addInitScript(TOUR);
  const p = await ctx.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await entrar(p, "ana");
  await p.goto(BASE + "/talentos/"); await p.waitForTimeout(1500);
  ok("selo Nova no menu antes de abrir o Jornal", (await p.getByLabel("Nova edição do Jornal").count()) > 0);
  await p.goto(BASE + "/jornal/"); await p.waitForTimeout(2500);
  ok("edição mostra a matéria da semana", await p.getByRole("heading", { name: "Matéria desta semana" }).isVisible());
  ok("matéria antiga fica fora da edição", (await p.getByRole("heading", { name: "Matéria da primeira semana" }).count()) === 0);
  ok("assinatura com curso e data", await p.getByText(/Por Lauren, Jornalismo · /).first().isVisible());
  ok("lista de edições anteriores", await p.getByRole("link", { name: /Edição nº 1 ·/ }).isVisible());
  await p.getByRole("link", { name: /Edição nº 1 ·/ }).click(); await p.waitForTimeout(1500);
  ok("edição anterior abre na mesma aba", ctx.pages().length === 1 && p.url().includes("edicao=1"));
  ok("edição anterior mostra a matéria da época", await p.getByRole("heading", { name: "Matéria da primeira semana" }).isVisible());
  ok("edição anterior sem a matéria nova", (await p.getByRole("heading", { name: "Matéria desta semana" }).count()) === 0);
  await p.getByRole("link", { name: "abrir a página da matéria →" }).click(); await p.waitForTimeout(1500);
  ok("página da matéria", await p.getByRole("heading", { level: 1, name: "Matéria da primeira semana" }).isVisible() && p.url().includes("/jornal/materia/?id=m-antiga"));
  ok("página mostra o texto", await p.getByText("Texto antigo dois.").isVisible());
  ok("sem rolagem lateral", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  if (fs.existsSync(AXE)) {
    for (const url of ["/jornal/", "/jornal/?edicao=1", "/jornal/materia/?id=m-nova"]) {
      await p.goto(BASE + url); await p.waitForTimeout(2000);
      await p.addScriptTag({ content: fs.readFileSync(AXE, "utf8") });
      const r = await p.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] }));
      ok(`axe ${url}`, r.violations.length === 0, r.violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0].html.slice(0, 90)}`).join(" | "));
    }
  } else out.push("SKIP axe (instale axe-core em /tmp/axe)");
  await p.goto(BASE + "/talentos/"); await p.waitForTimeout(1500);
  ok("selo some depois de abrir o Jornal", (await p.getByLabel("Nova edição do Jornal").count()) === 0);
  ok("sem erros de JS", erros.length === 0, erros.join(" | "));
} catch (e) { out.push("FAIL exceção " + e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
