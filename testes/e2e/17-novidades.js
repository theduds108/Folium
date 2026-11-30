// Novidades do app (30/11/2026): selo "Novo" no menu, página /novidades, some depois de vista e lembra no navegador.
const { chromium } = require("playwright");
const BASE = "http://localhost:3200";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } };

(async () => { const browser = await chromium.launch(); try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctx.addInitScript(TOUR);
  const page = await ctx.newPage();
  const erros = []; page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(BASE + "/"); await page.waitForTimeout(1500);
  ok("selo no botão do menu", await page.locator(".menu-botao .menu-selo").isVisible());
  await page.locator(".menu-botao").click();
  ok("item Novidades no menu", await page.getByRole("link", { name: /Novidades do app/ }).isVisible());
  await page.getByRole("link", { name: /Novidades do app/ }).click(); await page.waitForTimeout(1500);
  ok("abre na mesma aba", ctx.pages().length === 1 && page.url().includes("/novidades"));
  ok("lista as novidades", (await page.locator(".nv-item").count()) >= 3);
  ok("destaca como novas", (await page.locator(".nv-selo").count()) >= 3);
  ok("nada da equipe na lista", (await page.getByText(/métricas/i).count()) === 0);
  ok("sem rolagem lateral", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.reload(); await page.waitForTimeout(1500);
  ok("selo some depois de visto", (await page.locator(".menu-botao .menu-selo").count()) === 0);
  ok("novidades continuam no histórico", (await page.locator(".nv-item").count()) >= 3 && (await page.locator(".nv-selo").count()) === 0);
  ok("sem erros de script", erros.length === 0, erros.join("|"));
} finally { await browser.close(); console.log(out.join("\n")); if (out.some((l) => l.startsWith("FAIL"))) process.exit(1); } })();
