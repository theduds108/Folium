// Importar currículo em PDF (pdf.js): PDF simples e PDF do LinkedIn em duas colunas, lido no próprio navegador.
const { chromium } = require("playwright");
const path = require("path");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
(async () => { const browser = await chromium.launch(); try {
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "", servicos: [], habilidades: [], valor_referencia: "", whatsapp: "", email_contato: "", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => { for (const t of ["visitante","colaborador","contratante"]) { localStorage.setItem("folium-tour-"+t, "1"); localStorage.setItem("folium-tour-visto-"+t, "1"); } });
  const page = await ctx.newPage();
  const erros = []; page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill("ana"); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/meu-perfil/**"); await page.waitForTimeout(2000);
  const fx = (f) => path.join(__dirname, "fixtures", f);
  const abrir = async () => { await page.getByRole("button", { name: "Preencher com meu currículo" }).click(); await page.waitForTimeout(400); };
  // 1) PDF simples
  await abrir();
  await page.locator("dialog.importar-curriculo input[type=file]").setInputFiles(fx("curriculo-simples.pdf")); await page.waitForTimeout(4000);
  let txt = await page.locator("dialog.importar-curriculo").innerText();
  ok("PDF simples: sem erro de leitura", !/Não consegui|não reconheci|parece ser uma imagem/i.test(txt), txt.slice(0, 120).replace(/\n/g, " | "));
  ok("PDF simples: achou e-mail", /maria\.souza@exemplo\.com/.test(txt));
  ok("PDF simples: achou experiência", /Padaria Central/.test(txt));
  ok("PDF simples: achou habilidades", /Illustrator/.test(txt));
  out.push("INFO simples: " + txt.replace(/\s+/g, " ").slice(0, 400));
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  // 2) PDF do LinkedIn (duas colunas)
  await abrir();
  await page.locator("dialog.importar-curriculo").getByRole("tab", { name: "LinkedIn" }).click();
  await page.locator("dialog.importar-curriculo input[type=file]").setInputFiles(fx("curriculo-linkedin.pdf")); await page.waitForTimeout(4000);
  txt = await page.locator("dialog.importar-curriculo").innerText();
  ok("LinkedIn: sem erro de leitura", !/Não consegui|não reconheci|parece ser uma imagem/i.test(txt));
  ok("LinkedIn: achou e-mail da coluna lateral", /joao\.lima@exemplo\.com/.test(txt));
  ok("LinkedIn: achou experiência da coluna principal", /Jornal Universitário|Repórter Júnior/.test(txt));
  ok("LinkedIn: achou competências", /Fotografia/.test(txt));
  out.push("INFO linkedin: " + txt.replace(/\s+/g, " ").slice(0, 500));
  ok("sem erros de JavaScript", erros.length === 0, erros.join(" | "));
} catch (e) { out.push("FAIL exceção " + e.message.split("\n")[0]); try { await (browser.contexts()[0].pages()[0]).screenshot({ path: "/tmp/claude-0/dbg25.png" }); } catch {} } finally { await browser.close(); console.log(out.join("\n")); } })();
