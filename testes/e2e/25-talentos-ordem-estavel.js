// A ordem da tela de Talentos não pode mudar quando alguém edita o próprio perfil.
// Relato da Duda (01/12): qualquer alteração mínima (trocar uma vírgula na bio) jogava a pessoa para o topo
// da lista e empurrava os outros, inclusive quem acabou de entrar. Causa: a lista vinha por atualizado_em.
// Regra nova: mais novos no Fólium primeiro (criado_em), e a posição de cada um só muda quando chega gente nova.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const base = { cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "(14) 99123-4567", email_contato: "", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [], titulo: "Designer", sobre_longo: "", conclusao: "", semestre: 3, curso: "Design" };
const ordemNaTela = async (page) => {
  await page.goto(BASE + "/talentos/"); await page.waitForTimeout(2500);
  const textos = await page.locator(".polaroide").allInnerTexts();
  return textos.map((t) => ["Ana Souza", "Bia Rocha", "Caio Nunes"].find((n) => t.toLowerCase().includes(n.toLowerCase()))).filter(Boolean);
};
(async () => { const browser = await chromium.launch(); try {
  // Ana entrou primeiro, depois Bia, depois Caio (o mais novo).
  await post("perfis", { ...base, id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", criado_em: "2026-11-01T10:00:00Z" });
  await post("perfis", { ...base, id: "u-bia", slug: "bia-rocha", nome: "Bia Rocha", criado_em: "2026-11-10T10:00:00Z" });
  await post("perfis", { ...base, id: "u-caio", slug: "caio-nunes", nome: "Caio Nunes", criado_em: "2026-11-20T10:00:00Z" });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
  const page = await ctx.newPage();
  await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill("ana"); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/meu-perfil/**"); await page.waitForTimeout(2000); await page.keyboard.press("Escape");

  const antes = await ordemNaTela(page);
  ok("mais novos no Fólium aparecem primeiro", antes.join(",") === "Caio Nunes,Bia Rocha,Ana Souza", antes.join(","));

  // Ana faz uma alteração mínima no título e salva.
  await page.goto(BASE + "/meu-perfil/"); await page.waitForTimeout(2500); await page.keyboard.press("Escape");
  await page.getByLabel(/Título profissional/i).first().fill("Designer gráfica");
  await page.getByRole("button", { name: /Salvar portfólio/ }).first().click(); await page.waitForTimeout(2000);
  const p = (await (await fetch(MOCK + "/__state")).json()).db.perfis.find((x) => x.id === "u-aluna");
  ok("a alteração foi salva", p.titulo === "Designer gráfica", p.titulo);

  const depois = await ordemNaTela(page);
  ok("editar o perfil não muda a posição na lista", depois.join(",") === "Caio Nunes,Bia Rocha,Ana Souza" && depois.join(",") === antes.join(","), depois.join(","));

  // Chega gente nova: entra no topo, e quem já estava mantém a ordem entre si.
  await post("perfis", { ...base, id: "u-duda", slug: "duda-lima", nome: "Duda Lima", criado_em: "2026-12-01T10:00:00Z" });
  await page.goto(BASE + "/talentos/"); await page.waitForTimeout(2500);
  const primeiro = await page.locator(".polaroide").first().innerText();
  ok("quem acabou de entrar aparece no topo", /duda lima/i.test(primeiro), primeiro.replace(/\s+/g, " ").slice(0, 60));
  await ctx.close();
} catch (e) { out.push("ERRO " + e.message.split("\n")[0]); } await browser.close(); console.log(out.join("\n")); })();
