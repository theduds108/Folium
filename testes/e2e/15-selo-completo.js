// Selo "Portfólio completo": medidor do editor (o que falta leva à ficha certa) e selo no perfil e no cartão.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const svg = (c) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><rect width='400' height='300' fill='${c}'/></svg>`);
const completo = {
  cidade: "Bauru, SP", titulo: "Designer gráfica", foto_url: svg("#4f7a3a"),
  bio: "Faço identidade visual e social media para pequenos negócios de Bauru.",
  sobre_longo: "Comecei desenhando logos para amigos e hoje cuido da marca de três negócios da cidade. Gosto de processo, conversa e prazo combinado.",
  formacao: { grau: "Bacharelado", situacao: "Cursando", turno: "Noturno", inicio: "2024-02", outras: [] },
  servicos: ["Identidade visual"], habilidades: ["Figma", "Illustrator", "Photoshop"], valor_referencia: "",
  whatsapp: "14991234567", email_contato: "", disponivel: true, publicado: true, link_publico: true,
  links: { instagram: "@ana.design" }, experiencias: [{ cargo: "Estagiária de design", lugar: "Agência X", periodo: "", descricao: "" }],
  certificados: [], idiomas: [{ idioma: "Inglês", nivel: "Intermediário" }], modalidades: [], tipos_vaga: [],
};
(async () => { const browser = await chromium.launch(); try {
  await post("config_site", { chave: "vitrine_aberta", valor: false });
  // Ana: falta só a experiência. Beto: tudo preenchido.
  await post("perfis", { ...completo, id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, experiencias: [] });
  await post("perfis", { ...completo, id: "u-beto", slug: "beto-lima", nome: "Beto Lima", curso: "Jornalismo", semestre: 2 });
  // Caio: sem foto (algo que quem abre o link público consegue ver).
  await post("perfis", { ...completo, id: "u-caio", slug: "caio-reis", nome: "Caio Reis", curso: "Design", semestre: 4, foto_url: null });
  const trab = (id, perfil, ordem) => ({ id, perfil_id: perfil, titulo: "Trabalho " + id, tipo: "Identidade visual", descricao: "", ordem, imagem_url: svg("#8a5a3b"), galeria: [] });
  await post("trabalhos", [trab("a1", "u-aluna", 0), trab("a2", "u-aluna", 1), trab("b1", "u-beto", 0), trab("b2", "u-beto", 1), trab("c1", "u-caio", 0), trab("c2", "u-caio", 1)]);

  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    const tam = vp.width + "px";
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
    const page = await ctx.newPage();
    const erros = []; page.on("pageerror", (e) => erros.push(e.message));

    // Sem conta, pelo link público: o selo confere só o que a pessoa vê (contatos escondidos não contam).
    await page.goto(BASE + "/p/beto-lima"); await page.waitForTimeout(2500);
    ok(`${tam} perfil completo mostra o selo`, await page.locator(".perfil-selos .selo-completo").isVisible());
    await page.goto(BASE + "/p/caio-reis"); await page.waitForTimeout(2500);
    ok(`${tam} perfil incompleto não mostra o selo`, (await page.locator(".selo-completo").count()) === 0);

    // Aluna logada: medidor no editor.
    await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill("ana"); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL("**/meu-perfil/**"); await page.waitForTimeout(2500);
    ok(`${tam} medidor mostra 12/13`, /12\/13/.test(await page.locator(".medidor-topo").textContent()), await page.locator(".medidor-topo").textContent());
    ok(`${tam} medidor diz quanto falta para o selo`, /Falta 1 para ganhar o selo/.test(await page.locator(".medidor-chamada").textContent()));
    await page.locator(".medidor-item").filter({ hasText: "experiência" }).click(); await page.waitForTimeout(600);
    ok(`${tam} item leva à ficha Experiência`, await page.getByRole("button", { name: /Adicionar experiência/i }).first().isVisible().catch(() => false));
    await page.getByRole("button", { name: /Adicionar experiência/i }).first().click();
    await page.getByLabel("Cargo da experiência 1").fill("Monitora de design");
    await page.waitForTimeout(400);
    ok(`${tam} ao completar, o medidor mostra o selo`, await page.locator(".medidor-selo .selo-completo").isVisible());
    ok(`${tam} prévia do cartão com o selo`, await page.locator(".editor-previa .polaroide .selo-completo").isVisible());
    await page.screenshot({ path: `testes/e2e/capturas/selo-editor-${vp.width}.png`, fullPage: vp.width > 1000 });

    // Talentos (logada): cartão do Beto com o selo, da Ana (ainda não salvo) sem.
    await page.goto(BASE + "/talentos/"); await page.waitForTimeout(2500);
    ok(`${tam} cartão do perfil completo com selo`, await page.locator(".polaroide", { hasText: "Beto Lima" }).locator(".selo-completo").isVisible());
    ok(`${tam} cartão do incompleto sem selo`, (await page.locator(".polaroide", { hasText: "Ana Souza" }).locator(".selo-completo").count()) === 0);
    await page.goto(BASE + "/perfil/?u=beto-lima"); await page.waitForTimeout(2500);
    ok(`${tam} logada: perfil completo com selo`, await page.locator(".perfil-selos .selo-completo").isVisible());
    await page.screenshot({ path: `testes/e2e/capturas/selo-perfil-${vp.width}.png` });
    await page.goto(BASE + "/perfil/?u=ana-souza"); await page.waitForTimeout(2500);
    ok(`${tam} logada: sem experiência, sem selo`, (await page.locator(".selo-completo").count()) === 0);
    ok(`${tam} sem erros de JS`, erros.length === 0, erros.join(" | "));
    await ctx.close();
  }
} catch (e) { ok("execução", false, e.message.split("\n")[0]); } finally { await browser.close(); console.log(out.join("\n")); } })();
