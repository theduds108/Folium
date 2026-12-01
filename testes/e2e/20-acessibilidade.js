// Acessibilidade geral (30/11/2026): axe-core (WCAG 2.0/2.1/2.2 A e AA) nas páginas principais,
// como visitante, aluna e contratante, no celular e no computador. Também confere:
// foco visível ao navegar com Tab, link "Pular para o conteúdo", alvos de toque >= 24px e
// que nada fica se mexendo com "reduzir movimento" ligado.
// Precisa do axe-core em /tmp/axe (npm i axe-core --prefix /tmp/axe). Sem ele, pula o axe.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const out = []; const ok = (n, c, x = "") => out.push(`${c ? "PASS" : "FAIL"} ${n} ${x}`);
const post = (t, b) => fetch(`${MOCK}/rest/v1/${t}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const TOUR = () => { try { for (const t of ["visitante", "colaborador", "contratante"]) { localStorage.setItem("folium-tour-" + t, "1"); localStorage.setItem("folium-tour-visto-" + t, "1"); } localStorage.setItem("folium-pesquisa-adiada", String(Date.now())); } catch {} };
const AXE = "/tmp/axe/node_modules/axe-core/axe.min.js";
const DETALHE = !!process.env.A11Y_DETALHE;
async function entrar(page, usuario) {
  await page.goto(BASE + "/entrar/");
  await page.getByLabel("Nome de usuário ou e-mail").fill(usuario);
  await page.getByLabel("Senha", { exact: true }).fill("Senha#123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(2200);
}
const vaga = (id, titulo, servico, tipo, dias) => ({ id, titulo, empresa: "Empresa " + id, tipo, servico, cidade: "Bauru, SP", orcamento: "R$ 500", prazo: "15 dias", descricao: "Descrição da vaga.", contato: "contato@exemplo.com", status: "aprovada", destaque: false, criada_em: new Date(Date.now() - dias * 86400000).toISOString() });

const PAGINAS = {
  visitante: ["/", "/talentos/", "/oportunidades/", "/jornal/", "/novidades/", "/parcerias/", "/feedback/", "/entrar/", "/planos/", "/guia/", "/sobre/"],
  ana: ["/", "/talentos/", "/perfil/?u=ana-souza", "/oportunidades/", "/painel/", "/meu-perfil/", "/feedback/", "/jornal/", "/novidades/", "/parcerias/"],
  empresa: ["/talentos/", "/perfil/?u=ana-souza", "/oportunidades/", "/painel/", "/publicar/", "/feedback/"],
};

(async () => { const browser = await chromium.launch(); try {
  await post("perfis", { id: "u-aluna", slug: "ana-souza", nome: "Ana Souza", curso: "Design", semestre: 3, cidade: "Bauru, SP", bio: "Designer de identidade visual.", servicos: ["Identidade visual"], habilidades: ["Figma"], valor_referencia: "R$ 300", whatsapp: "(14) 99123-4567", email_contato: "", disponivel: true, publicado: true, links: {}, experiencias: [], certificados: [], idiomas: [], modalidades: [], tipos_vaga: ["Freela"] });
  await post("trabalhos", [{ id: "t1", perfil_id: "u-aluna", titulo: "Logo café", tipo: "Identidade visual", descricao: "Marca para cafeteria.", ordem: 0, galeria: [] }]);
  await post("oportunidades", [vaga("v1", "Identidade visual para cafeteria", "Identidade visual", "Freela", 1), vaga("v2", "Fotos para cardápio", "Fotografia", "Projeto", 3)]);
  await post("jornal_materias", { id: "m1", publico: "todos", editoria: "Carreira", linha_fina: "Resumo.", autor: "Lauren", autor_curso: "Jornalismo", imagem_url: null, imagem_alt: "", previa: true, publicada: true, titulo: "Matéria da semana", texto: "Texto um.\n\nTexto dois.", publicada_em: new Date().toISOString() });
  const temAxe = fs.existsSync(AXE);
  if (!temAxe) out.push("SKIP axe (instale axe-core em /tmp/axe)");
  for (const quem of Object.keys(PAGINAS)) for (const vp of [{ n: "cel", v: { width: 390, height: 844 }, m: true }, { n: "pc", v: { width: 1366, height: 800 } }]) {
    const ctx = await browser.newContext({ viewport: vp.v, isMobile: vp.m, hasTouch: vp.m, reducedMotion: "reduce" });
    await ctx.addInitScript(TOUR);
    const p = await ctx.newPage();
    if (quem !== "visitante") await entrar(p, quem);
    for (const url of PAGINAS[quem]) {
      await p.goto(BASE + url); await p.waitForTimeout(1800);
      const nome = `${quem}/${vp.n} ${url}`;
      if (temAxe) {
        await p.addScriptTag({ path: AXE });
        const r = await p.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
        ok(`axe ${nome}`, r.violations.length === 0, r.violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes.slice(0, DETALHE ? 6 : 1).map((n) => n.target.join(" ") + " " + (DETALHE ? (n.any[0]?.message || "") : "")).join(" || ")}`).join(" | "));
      }
      // "Pular para o conteúdo" é o primeiro Tab e leva ao <main>.
      await p.keyboard.press("Tab");
      const pulo = await p.evaluate(() => { const a = document.activeElement; return { txt: a?.textContent?.trim(), href: a?.getAttribute("href"), main: !!document.querySelector("main#conteudo") }; });
      ok(`pular conteúdo ${nome}`, /pular/i.test(pulo.txt || "") && pulo.href === "#conteudo" && pulo.main, JSON.stringify(pulo));
      // Foco visível: os 12 primeiros Tabs têm contorno/sombra visível.
      const semFoco = [];
      for (let i = 0; i < 12; i++) {
        await p.keyboard.press("Tab");
        const f = await p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const s = getComputedStyle(a); const vis = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || (s.boxShadow && s.boxShadow !== "none"); return vis ? null : (a.tagName + " " + (a.textContent || a.getAttribute("aria-label") || "").trim().slice(0, 30)); });
        if (f) semFoco.push(f);
      }
      ok(`foco visível ${nome}`, semFoco.length === 0, semFoco.join(" ; "));
      // Alvos de toque (celular): links/botões fora de texto corrido com pelo menos 24×24px.
      if (vp.m) {
        const pequenos = await p.evaluate(() => Array.from(document.querySelectorAll("a[href], button, input[type=checkbox], input[type=radio], select, [role=button], summary")).filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; const st = getComputedStyle(e); if (st.visibility === "hidden") return false; if (e.tagName === "A" && st.display === "inline" && e.parentElement && /^(P|LI|SPAN|SMALL|DD|TD|LABEL|EM|STRONG)$/.test(e.parentElement.tagName) && (e.parentElement.textContent || "").trim().length > (e.textContent || "").trim().length + 3) return false; return r.width < 24 || r.height < 24; }).map((e) => `${e.tagName.toLowerCase()}"${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 20)}"${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
        ok(`alvos de toque ${nome}`, pequenos.length === 0, pequenos.slice(0, 8).join(" ; "));
      }
      // Reduzir movimento: nenhuma animação infinita rodando.
      const infinitas = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).map((a) => a.animationName || a.effect?.target?.className?.toString().slice(0, 30)));
      ok(`movimento reduzido ${nome}`, infinitas.length === 0, infinitas.join(","));
    }
    await ctx.close();
  }
} catch (e) { out.push("FAIL erro " + e.message); } finally { await browser.close(); console.log(out.join("\n")); } })();
