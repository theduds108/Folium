// Formação (grau, início do curso) não pode sumir nem ser apagada quando o banco não deixa ler a coluna.
// Relato da Duda (01/12): salvava grau e início do curso, voltava e estava vazio, e o selo seguia "incompleto".
// Causa: sem permissão de leitura na coluna formacao, o site lia o perfil sem ela (em silêncio), mostrava a ficha
// vazia e, no Salvar seguinte, gravava a formação vazia por cima.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const FORMACAO = { grau: "Bacharelado", situacao: "Cursando", turno: "Noturno", inicio: "2024-02", outras: [] };
const base = { cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "(14) 99123-4567", email_contato: "", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [], titulo: "Designer", sobre_longo: "", conclusao: "" };
const perfilNoBanco = async () => (await (await fetch(MOCK + "/__state")).json()).db.perfis.find((x) => x.id === "u-aluna");
(async () => { const browser = await chromium.launch(); try {
  await post("perfis", { ...base, id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, formacao: FORMACAO });
  await fetch(MOCK + "/__semleitura?c=formacao");
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } });
  const page = await ctx.newPage();
  await page.goto(BASE + "/entrar/"); await page.getByLabel("Nome de usuário ou e-mail").fill("ana"); await page.getByLabel("Senha", { exact: true }).fill("Senha#123"); await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/meu-perfil/**"); await page.waitForTimeout(2000); await page.keyboard.press("Escape");

  // 1. Banco sem leitura da formação: o editor avisa em vez de mostrar a ficha vazia como se nada tivesse sido salvo.
  await page.locator(".ficha-aba", { hasText: "Formação" }).first().click();
  ok("avisa que a formação não pôde ser carregada", await page.getByText(/formação não pôde ser carregada/i).first().isVisible().catch(() => false));

  // 2. Salvar outra coisa não apaga a formação que já está no banco.
  await page.locator(".ficha-aba", { hasText: "Você" }).first().click();
  await page.getByLabel(/Título profissional/i).first().fill("Designer gráfica");
  await page.getByRole("button", { name: /Salvar portfólio/ }).first().click(); await page.waitForTimeout(2000);
  let p = await perfilNoBanco();
  ok("salva o título", p.titulo === "Designer gráfica", p.titulo);
  ok("não apaga a formação ao salvar outra ficha", JSON.stringify(p.formacao) === JSON.stringify(FORMACAO), JSON.stringify(p.formacao));

  // 3. Se a aluna preencher a formação de novo, o que ela escreveu é gravado.
  await page.locator(".ficha-aba", { hasText: "Formação" }).first().click();
  await page.getByLabel("Grau").click(); await page.getByRole("option", { name: "Licenciatura" }).click();
  await page.getByLabel("Início do curso").fill("2024-02");
  await page.getByRole("button", { name: /Salvar portfólio/ }).first().click(); await page.waitForTimeout(2000);
  p = await perfilNoBanco();
  ok("grava a formação preenchida de novo", p.formacao && p.formacao.grau === "Licenciatura" && p.formacao.inicio === "2024-02", JSON.stringify(p.formacao));

  // 4. Depois do SQL (leitura liberada), a mesma sessão volta a ler a formação: nada fica "preso" sem ela.
  await fetch(MOCK + "/__semleitura?c=formacao&volta=1");
  await page.reload(); await page.waitForTimeout(2500); await page.keyboard.press("Escape");
  await page.locator(".ficha-aba", { hasText: "Formação" }).first().click();
  ok("editor mostra o grau salvo", /Licenciatura/.test(await page.getByLabel("Grau").innerText()), await page.getByLabel("Grau").innerText());
  ok("editor mostra o início do curso salvo", (await page.getByLabel("Início do curso").inputValue()) === "2024-02");
  ok("sem aviso quando a leitura funciona", !(await page.getByText(/formação não pôde ser carregada/i).first().isVisible().catch(() => false)));
  ok("medidor não cobra mais a formação", !(await page.getByText("Complete a formação com grau e início do curso").first().isVisible().catch(() => false)));

  // 5. Navegando sem recarregar: uma falha da formação numa página não faz o site esquecer a formação nas outras.
  await fetch(MOCK + "/__semleitura?c=formacao");
  await page.goto(BASE + "/talentos/"); await page.waitForTimeout(2000);
  await fetch(MOCK + "/__semleitura?c=formacao&volta=1");
  await page.getByRole("link", { name: /Meu portfólio/ }).first().click().catch(() => page.goto(BASE + "/meu-perfil/"));
  await page.waitForTimeout(2500); await page.keyboard.press("Escape");
  await page.locator(".ficha-aba", { hasText: "Formação" }).first().click();
  ok("formação volta depois de uma falha em outra página", /Licenciatura/.test(await page.getByLabel("Grau").innerText()), await page.getByLabel("Grau").innerText());
  await ctx.close();
} catch (e) { out.push("ERRO " + e.message.split("\n")[0]); } await browser.close(); console.log(out.join("\n")); })();
