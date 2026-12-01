// Favoritos de talentos (30/11/2026): só Premium favorita; grátis vê convite da lista de espera; lista e anotação só do dono.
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
  await p.getByRole("button", { name: "Entrar", exact: true }).click(); await p.waitForTimeout(2000);
}
(async () => { const browser = await chromium.launch(); try {
  for (const [id, slug, nome, curso] of [["u-aluna", "ana-souza", "Ana Souza", "Design"], ["u-x", "bruno-gil", "Bruno Gil", "Jornalismo"]])
    await post("perfis", { id, slug, nome, curso, semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "a@x.com", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  for (const [nome, vp] of [["celular", { width: 390, height: 844 }], ["computador", { width: 1366, height: 800 }]]) {
    // ---- conta grátis: bloqueado, com convite
    await fetch(MOCK + "/rest/v1/contas?id=eq.u-empresa", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ plano: "gratis", plano_pedido: null }) });
    const ctx = await browser.newContext({ viewport: vp, isMobile: nome === "celular", hasTouch: nome === "celular", reducedMotion: "reduce" });
    await ctx.addInitScript(TOUR);
    const p = await ctx.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
    await entrar(p, "empresa");
    await p.goto(BASE + "/talentos/"); await p.waitForTimeout(2500);
    const estrelaGratis = p.getByRole("button", { name: /Favoritar Ana Souza \(Premium\)/ });
    ok(`${nome}: grátis vê a estrela bloqueada`, await estrelaGratis.isVisible());
    await estrelaGratis.click(); await p.waitForTimeout(400);
    ok(`${nome}: abre convite para a lista de espera`, await p.getByRole("button", { name: "Me avise quando abrir" }).isVisible());
    await p.getByRole("button", { name: "Me avise quando abrir" }).click(); await p.waitForTimeout(1200);
    ok(`${nome}: entra na lista de espera`, (await estado()).db.contas.find((c) => c.id === "u-empresa").plano_pedido === "premium");
    await p.screenshot({ path: `testes/e2e/capturas/favoritos-gratis-${nome}.png` });
    await p.keyboard.press("Escape");
    await p.goto(BASE + "/painel/"); await p.waitForTimeout(2000);
    ok(`${nome}: painel grátis mostra a trava`, await p.getByRole("heading", { name: "Guarde quem chamou sua atenção" }).isVisible());
    // tentativa direta (como quem burla a tela) é barrada pelo banco
    const burla = await p.evaluate(async () => { const r = await fetch("http://localhost:54321/rest/v1/salvos", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.includes("auth-token")) || "x") || "{}")).find((v) => typeof v === "string" && v.split(".").length === 3) }, body: JSON.stringify({ contratante_id: "u-empresa", perfil_slug: "ana-souza" }) }); return r.status; });
    ok(`${nome}: banco recusa favorito de conta grátis`, burla === 403, String(burla));
    await ctx.close();

    // ---- conta Premium
    await fetch(MOCK + "/rest/v1/contas?id=eq.u-empresa", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ plano: "premium" }) });
    const c2 = await browser.newContext({ viewport: vp, isMobile: nome === "celular", hasTouch: nome === "celular", reducedMotion: "reduce" });
    await c2.addInitScript(TOUR);
    const q = await c2.newPage(); const erros2 = []; q.on("pageerror", (e) => erros2.push(e.message));
    await entrar(q, "empresa");
    await q.goto(BASE + "/talentos/"); await q.waitForTimeout(2500);
    const est = q.getByRole("button", { name: "Favoritar Ana Souza", exact: true });
    ok(`${nome}: Premium vê a estrela`, await est.isVisible());
    await est.click(); await q.waitForTimeout(800);
    ok(`${nome}: estrela marcada`, (await q.getByRole("button", { name: "Tirar Ana Souza dos favoritos" }).getAttribute("aria-pressed")) === "true");
    ok(`${nome}: gravou no banco`, (await estado()).db.salvos.some((s) => s.contratante_id === "u-empresa" && s.perfil_slug === "ana-souza"));
    ok(`${nome}: sem rolagem lateral`, await q.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await q.screenshot({ path: `testes/e2e/capturas/favoritos-busca-${nome}.png` });
    // pelo portfólio
    await q.goto(BASE + "/perfil/?u=bruno-gil"); await q.waitForTimeout(2500);
    const noPerfil = q.getByRole("button", { name: "Favoritar", exact: true });
    if (await noPerfil.count()) { await noPerfil.click(); await q.waitForTimeout(800); }
    ok(`${nome}: favorita pelo portfólio`, (await estado()).db.salvos.some((s) => s.perfil_slug === "bruno-gil"));
    // painel
    await q.goto(BASE + "/painel/"); await q.waitForTimeout(2500);
    ok(`${nome}: painel lista os 2 favoritos`, (await q.getByRole("list", { name: "Seus favoritos" }).getByRole("listitem").count()) === 2);
    const nota = q.getByLabel("Sua anotação sobre Ana Souza");
    await nota.fill("Chamar para a campanha de março");
    // O painel lista o favorito mais recente primeiro (order=criado_em.desc): clica no botão do cartão da Ana.
    await q.getByRole("listitem").filter({ has: nota }).getByRole("button", { name: "Salvar anotação" }).click(); await q.waitForTimeout(800);
    ok(`${nome}: anotação gravada`, (await estado()).db.salvos.find((s) => s.perfil_slug === "ana-souza").nota === "Chamar para a campanha de março");
    await q.screenshot({ path: `testes/e2e/capturas/favoritos-painel-${nome}.png`, fullPage: true });
    // tirar
    await q.getByRole("button", { name: "Tirar Bruno Gil dos favoritos" }).click(); await q.waitForTimeout(800);
    ok(`${nome}: tirar dos favoritos`, !(await estado()).db.salvos.some((s) => s.perfil_slug === "bruno-gil"));
    await q.getByRole("button", { name: "Tirar Ana Souza dos favoritos" }).click(); await q.waitForTimeout(800);
    ok(`${nome}: sem erros de JS`, erros.length + erros2.length === 0, erros.concat(erros2).join(" | "));
    await c2.close();
  }
} catch (e) { out.push("FAIL exceção " + e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
