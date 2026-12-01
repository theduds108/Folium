// Aviso do painel da equipe (01/12/2026): depois de "Liberar Premium" o aviso "Premium liberado." ficava
// numa coluna estreita à esquerda e empurrava o conteúdo de todas as abas. Agora é uma faixa de largura
// total, some sozinho e não acompanha a troca de aba. Também confere Mensagens sem conversas (cartão
// de largura cheia, sem "Escolha uma conversa ao lado") e a prévia Premium de "Seu portfólio em números".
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
const largura = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().width : 0; }, sel);

(async () => { const browser = await chromium.launch(); try {
  await post("equipe", { id: "u-gi" });
  for (const vp of [{ width: 1366, height: 800, nome: "computador" }, { width: 390, height: 844, nome: "celular" }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: "reduce" });
    await ctx.addInitScript(TOUR);
    const eq = await ctx.newPage();
    await entrar(eq, "gi");
    await eq.goto(BASE + "/equipe/"); await eq.waitForTimeout(2000);
    await eq.getByRole("tab", { name: /Planos/ }).click(); await eq.waitForTimeout(400);
    const alvo = vp.nome === "computador" ? "ana.123" : "contato@empresa";
    const conta = eq.locator(".equipe-conta", { hasText: alvo });
    if (await conta.getByRole("button", { name: "Liberar Premium" }).isVisible()) {
      await conta.getByRole("button", { name: "Liberar Premium" }).click(); await eq.waitForTimeout(300);
      await eq.getByRole("button", { name: "Sim, liberar" }).click(); await eq.waitForTimeout(1200);
    }
    const aviso = eq.locator(".aviso-painel");
    ok(`${vp.nome}: aviso aparece`, await aviso.isVisible() && /Premium liberado/.test(await aviso.innerText()));
    const wAviso = await largura(eq, ".aviso-painel"), wAbas = await largura(eq, ".abas-equipe");
    ok(`${vp.nome}: aviso tem a largura do painel`, wAviso >= wAbas - 2, `(${Math.round(wAviso)} x ${Math.round(wAbas)})`);
    const wLista = await largura(eq, ".equipe-planos, .equipe-lista");
    ok(`${vp.nome}: lista de contas não encolhe`, wLista >= wAbas - 2, `(${Math.round(wLista)} x ${Math.round(wAbas)})`);
    ok(`${vp.nome}: sem rolagem lateral`, await eq.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await eq.screenshot({ path: `testes/e2e/capturas/27-aviso-${vp.nome}.png` });
    await eq.getByRole("tab", { name: "Métricas" }).click(); await eq.waitForTimeout(500);
    ok(`${vp.nome}: aviso não acompanha a troca de aba`, !(await aviso.isVisible()));
    await eq.screenshot({ path: `testes/e2e/capturas/27-metricas-${vp.nome}.png` });
    await ctx.close();
  }
  // Some sozinho em alguns segundos
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: "reduce" });
    await ctx.addInitScript(TOUR);
    const eq = await ctx.newPage();
    await entrar(eq, "gi");
    await eq.goto(BASE + "/equipe/"); await eq.waitForTimeout(2000);
    await eq.getByRole("tab", { name: /Planos/ }).click(); await eq.waitForTimeout(400);
    await eq.locator(".equipe-conta", { hasText: "ana.123" }).getByRole("button", { name: /Voltar ao grátis/ }).click(); await eq.waitForTimeout(300);
    const sim = eq.getByRole("button", { name: /^Sim/ });
    if (await sim.isVisible()) await sim.click();
    await eq.waitForTimeout(1200);
    ok("aviso de voltar ao grátis aparece", await eq.locator(".aviso-painel").isVisible());
    await eq.waitForTimeout(5500);
    ok("aviso some sozinho", !(await eq.locator(".aviso-painel").isVisible()));
    ok("conta voltou ao grátis", (await estado()).db.contas.find((c) => c.id === "u-aluna").plano === "gratis");
    await ctx.close();
  }
  // Mensagens sem conversas e prévia Premium do aluno
  for (const vp of [{ width: 1366, height: 800, nome: "computador" }, { width: 390, height: 844, nome: "celular" }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: "reduce" });
    await ctx.addInitScript(TOUR);
    const al = await ctx.newPage();
    await entrar(al, "ana");
    await al.goto(BASE + "/mensagens/"); await al.waitForTimeout(2000);
    ok(`${vp.nome}: mensagens vazias sem "Escolha uma conversa"`, !(await al.getByText("Escolha uma conversa ao lado.").isVisible()));
    const wCartao = await largura(al, ".mensagens-sem-conversas");
    ok(`${vp.nome}: cartão de mensagens vazias não fica estreito`, wCartao > Math.min(500, vp.width - 60), `(${Math.round(wCartao)})`);
    await al.screenshot({ path: `testes/e2e/capturas/27-mensagens-${vp.nome}.png` });
    await al.goto(BASE + "/meu-perfil/"); await al.waitForTimeout(2500);
    const previa = al.locator(".previa-premium");
    if (await previa.count()) {
      await previa.scrollIntoViewIfNeeded();
      const cabe = await al.evaluate(() => {
        const p = document.querySelector(".previa-premium").getBoundingClientRect();
        return [...document.querySelectorAll(".previa-premium-aviso > *")].every((f) => { const r = f.getBoundingClientRect(); return r.top >= p.top - 1 && r.bottom <= p.bottom + 1; });
      });
      ok(`${vp.nome}: prévia Premium sem texto cortado`, cabe);
      await previa.screenshot({ path: `testes/e2e/capturas/27-previa-premium-${vp.nome}.png` });
    } else ok(`${vp.nome}: prévia Premium presente`, false);
    await ctx.close();
  }
} catch (e) { ok("execução sem erro", false, e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
