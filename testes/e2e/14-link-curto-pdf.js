// Link curto do portfólio (/p/<endereço>) e PDF com marca, link e QR code, sem contatos.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const base = { cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "ana.contato@exemplo.com", disponivel: true, publicado: true, links: { instagram: "@ana.secreta" }, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] };
const svg = (c) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><rect width='400' height='300' fill='${c}'/></svg>`);
const semContato = (html) => !/14991234567|wa\.me|ana\.contato|mailto:|ana\.secreta/.test(html);
(async () => { const browser = await chromium.launch(); try {
  // A vitrine aberta do pitch fica fechada aqui: o link curto tem de valer pelo "Link público" do aluno.
  await post("config_site", { chave: "vitrine_aberta", valor: false });
  await post("perfis", { ...base, id: "u-ana", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, link_publico: true });
  await post("perfis", { ...base, id: "u-beto", slug: "beto-lima", nome: "Beto Lima", curso: "Jornalismo", semestre: 2, link_publico: false });
  await post("trabalhos", [{ id: "t1", perfil_id: "u-ana", titulo: "Marca da padaria", tipo: "Identidade visual", descricao: "", ordem: 0, imagem_url: svg("#5b7a3a"), galeria: [svg("#8a5a3b"), svg("#2f4f2f")] }]);
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
    const page = await ctx.newPage();
    const tam = vp.width + "px";
    const erros = []; page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/p/ana-souza"); await page.waitForTimeout(2500);
    ok(`${tam} /p/ana-souza abre o portfólio sem login`, await page.getByRole("heading", { name: "Ana Souza" }).isVisible());
    ok(`${tam} endereço continua curto`, new URL(page.url()).pathname === "/p/ana-souza/", page.url());
    ok(`${tam} sem contatos na página`, semContato(await page.content()));
    ok(`${tam} faixa e QR do PDF escondidos na tela`, !(await page.locator(".pdf-cabecalho").isVisible()) && !(await page.locator(".pdf-link").isVisible()));
    ok(`${tam} botão Baixar em PDF`, await page.getByRole("button", { name: "Baixar em PDF" }).isVisible());
    await page.emulateMedia({ media: "print" });
    ok(`${tam} PDF: faixa com a marca`, await page.locator(".pdf-cabecalho").isVisible());
    ok(`${tam} PDF: link curto impresso`, (await page.locator(".pdf-link-url").textContent())?.endsWith("/p/ana-souza"));
    ok(`${tam} PDF: QR code`, await page.locator(".pdf-qr path").count() === 1);
    ok(`${tam} PDF: miniaturas da galeria`, await page.locator(".galeria-miniaturas img").count() === 2);
    ok(`${tam} PDF: setas do carrossel somem`, !(await page.locator(".galeria-seta").first().isVisible()));
    ok(`${tam} PDF: cabeçalho do site some`, !(await page.locator(".cabecalho").isVisible()));
    await page.emulateMedia({ media: "screen" });
    // Nome do arquivo: o título da página muda só durante a impressão e volta depois.
    await page.evaluate(() => { window.__titulos = []; window.print = () => { window.__titulos.push(document.title); window.dispatchEvent(new Event("afterprint")); }; });
    await page.getByRole("button", { name: "Baixar em PDF" }).click(); await page.waitForTimeout(500);
    const t = await page.evaluate(() => ({ no: window.__titulos[0], depois: document.title }));
    ok(`${tam} PDF: arquivo com o nome da aluna`, t.no === "Portfólio Ana Souza - Fólium", t.no);
    ok(`${tam} título volta depois`, t.depois !== t.no);
    ok(`${tam} sem erros de JS`, erros.length === 0, erros.join(" | "));

    await page.goto(BASE + "/p/beto-lima/"); await page.waitForTimeout(2500);
    ok(`${tam} sem link público: pede conta`, await page.getByText("Entre para ver este portfólio").isVisible());
    ok(`${tam} sem link público: nada do Beto`, !/Beto Lima/.test(await page.content()));
    await page.goto(BASE + "/p/Nao..Existe/"); await page.waitForTimeout(2000);
    ok(`${tam} endereço inválido não quebra`, await page.getByText("Entre para ver este portfólio").isVisible());
    await page.goto(BASE + "/perfil/?u=ana-souza"); await page.waitForTimeout(2500);
    ok(`${tam} endereço antigo continua valendo`, await page.getByRole("heading", { name: "Ana Souza" }).isVisible());
    await page.screenshot({ path: `testes/e2e/capturas/link-curto-${vp.width}.png` });
    await ctx.close();
  }
} catch (e) { ok("execução", false, e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
