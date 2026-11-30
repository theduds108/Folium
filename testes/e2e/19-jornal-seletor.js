// Seletor de destaques do Jornal (30/11/2026): lista em cartões com busca, teclado e opção "Automático" em destaque.
const { chromium } = require("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const estado = async () => (await fetch(MOCK + "/__state")).json();
const TOUR = () => { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } };
(async () => { const browser = await chromium.launch(); try {
  await post("equipe", { id: "u-gi" });
  for (const [id, slug, nome, curso] of [["u-aluna", "ana-souza", "Ana Souza", "Design"], ["u-x", "bruno-gil", "Bruno Gil", "Jornalismo"]])
    await post("perfis", { id, slug, nome, curso, semestre: 3, cidade: "Bauru, SP", bio: "bio", servicos: ["Identidade visual"], habilidades: [], valor_referencia: "", whatsapp: "14991234567", email_contato: "a@x.com", disponivel: true, publicado: true, link_publico: false, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: [] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await ctx.addInitScript(TOUR);
  const p = await ctx.newPage(); const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(BASE + "/entrar/");
  await p.getByLabel("Nome de usuário ou e-mail").fill("gi");
  await p.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await p.getByRole("button", { name: "Entrar", exact: true }).click(); await p.waitForTimeout(2000);
  await p.goto(BASE + "/equipe/"); await p.waitForTimeout(2000);
  await p.getByRole("tab", { name: "Jornal" }).click(); await p.waitForTimeout(800);
  const botao = p.getByRole("button", { name: /Talento ou perfil da semana/ });
  ok("começa em Automático", /Automático/.test(await botao.innerText()));
  await botao.click();
  ok("lista em cartões com curso", await p.getByRole("option", { name: /Ana Souza/ }).getByText("Design").isVisible());
  ok("Automático é a primeira opção", /Automático/.test(await p.getByRole("option").first().innerText()));
  await p.getByLabel("Buscar na lista").fill("jorn");
  ok("busca pelo curso", (await p.getByRole("option").count()) === 1 && await p.getByRole("option", { name: /Bruno Gil/ }).isVisible());
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  ok("escolha pelo teclado", /Bruno Gil/.test(await botao.innerText()));
  ok("sem rolagem lateral", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await p.screenshot({ path: "testes/e2e/capturas/seletor-jornal-390.png" });
  await p.getByRole("button", { name: "Salvar talento" }).click(); await p.waitForTimeout(1000);
  const d = (await estado()).db.jornal_destaques?.[0];
  ok("destaque gravado", d && d.ref === "bruno-gil", JSON.stringify(d));
  ok("sem erros de JS", erros.length === 0, erros.join(" | "));
} catch (e) { out.push("FAIL exceção " + e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
