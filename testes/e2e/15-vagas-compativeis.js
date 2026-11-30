// Vagas para você: compatibilidade entre o perfil do aluno (curso, serviços, habilidades, tipo, cidade) e as vagas.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const entrar = async (page, u) => { await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill(u); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForTimeout(2500); };
const vaga = (id, titulo, servico, tipo, descricao, dias, extra = {}) => ({ id, titulo, empresa: "Empresa " + id, tipo, servico, cidade: "Bauru, SP", orcamento: "", prazo: "", descricao, contato: "contato@exemplo.com", status: "aprovada", destaque: false, criada_em: new Date(Date.now() - dias * 86400000).toISOString(), ...extra });
(async () => { const browser = await chromium.launch(); try {
  // A mais recente não combina; a mais antiga é a que mais combina.
  await post("oportunidades", [
    vaga("v-recente", "Aulas de reforço de matemática", "Aulas particulares e reforço", "Projeto", "Reforço escolar para o ensino médio.", 0, { cidade: "Jaú, SP" }),
    vaga("v-media", "Fotos para cardápio", "Fotografia", "Freela", "Ensaio de pratos com Lightroom.", 3),
    vaga("v-top", "Identidade visual para cafeteria", "Identidade visual", "Freela", "Logo e papelaria. Precisa saber Figma e Illustrator.", 10),
  ]);
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "", servicos: ["Identidade visual"], habilidades: ["Figma", "Illustrator", "R"], valor_referencia: "", whatsapp: "14991234567", email_contato: "", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: ["Freela"] });
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
    const page = await ctx.newPage();
    const tam = vp.width + "px";
    const erros = []; page.on("pageerror", (e) => erros.push(e.message));
    await entrar(page, "ana");
    await page.goto(BASE + "/meu-perfil/"); await page.waitForTimeout(3000);
    const cartao = page.locator(".vagas-para-voce");
    ok(`${tam} painel mostra "Vagas para você"`, await cartao.isVisible());
    const titulos = await cartao.locator(".vagas-para-voce-titulo").allTextContents();
    ok(`${tam} a que mais combina vem primeiro`, titulos[0] === "Identidade visual para cafeteria", titulos.join(" | "));
    ok(`${tam} vaga fora do perfil não entra`, !titulos.includes("Aulas de reforço de matemática"), titulos.join(" | "));
    const selo = await cartao.locator(".compat").first().textContent();
    // 40 serviço + 20 área do curso + 20 (Figma, Illustrator; "R" sozinho não conta) + 10 tipo + 5 cidade = 95
    ok(`${tam} nota transparente (95%)`, /Combina muito\s*95%/.test(selo || ""), selo);
    const motivos = await cartao.locator(".compat-motivos").first().textContent();
    ok(`${tam} mostra por que combina`, /Você oferece Identidade visual/.test(motivos || "") && /área do seu curso/.test(motivos || ""), motivos);
    // Muda as habilidades no rascunho: o cartão acompanha sem salvar.
    await page.goto(BASE + "/meu-perfil/"); await page.waitForTimeout(2500);
    await page.getByRole("button", { name: /Sobre mim/ }).first().click().catch(() => undefined); await page.waitForTimeout(500);
    const hab = page.locator("input[placeholder='Figma, Lightroom, Redação…']");
    if (await hab.isVisible()) {
      await hab.fill("Lightroom"); await page.waitForTimeout(400);
      const sel = await cartao.locator(".vagas-para-voce-lista li", { hasText: "Fotos para cardápio" }).locator(".compat-motivos").textContent().catch(() => "");
      ok(`${tam} atualiza enquanto preenche`, /Lightroom/.test(sel || ""), sel);
    } else ok(`${tam} atualiza enquanto preenche`, false, "campo de habilidades não achado");

    // Link leva ao mural, na mesma aba, já ordenado por compatibilidade.
    await page.goto(BASE + "/meu-perfil/"); await page.waitForTimeout(2500);
    const link = page.getByRole("link", { name: /Ver todas por compatibilidade/ });
    ok(`${tam} link interno sem nova aba`, (await link.getAttribute("target")) === null);
    await link.click(); await page.waitForTimeout(3000);
    ok(`${tam} chegou no mural`, page.url().includes("/oportunidades"), page.url());
    const ordem = await page.locator(".vaga h3").allTextContents();
    ok(`${tam} mural ordenado por compatibilidade`, ordem[0] === "Identidade visual para cafeteria" && ordem[ordem.length - 1] === "Aulas de reforço de matemática", ordem.join(" | "));
    ok(`${tam} opção "Mais compatíveis" marcada`, await page.getByLabel("Mais compatíveis").isChecked());
    await page.getByLabel("Mais recentes").check(); await page.waitForTimeout(300);
    const recentes = await page.locator(".vaga h3").allTextContents();
    ok(`${tam} "Mais recentes" volta à ordem de publicação`, recentes[0] === "Aulas de reforço de matemática", recentes.join(" | "));
    ok(`${tam} selo nos cartões do mural`, (await page.locator(".vaga .compat").count()) === 2);
    ok(`${tam} sem rolagem lateral`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await page.screenshot({ path: `testes/e2e/capturas/vagas-compativeis-${vp.width}.png`, fullPage: false });
    ok(`${tam} sem erros de JS`, erros.length === 0, erros.join(" | "));
    await ctx.close();
  }
  // Contratante não vê compatibilidade nem a ordenação.
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
  const page = await ctx.newPage();
  await entrar(page, "empresa");
  await page.goto(BASE + "/oportunidades/?ordem=compatibilidade"); await page.waitForTimeout(3000);
  ok("contratante: sem selo e sem 'Ordenar'", (await page.locator(".compat").count()) === 0 && !(await page.getByLabel("Mais compatíveis").isVisible().catch(() => false)));
  await ctx.close();
} catch (e) { ok("execução", false, e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
