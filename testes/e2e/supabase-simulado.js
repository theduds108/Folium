// Supabase simulado (auth + PostgREST mínimo) para testes E2E do Fólium.
const http = require("http");
const crypto = require("crypto");
const PORT = 54321;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const log = [];
const users = [
  { id: "u-aluna", email: "ana.123@alunos.unisagrado.edu.br", password: "Senha#123", user_metadata: { nome_usuario: "ana", tem_senha: true } },
  { id: "u-empresa", email: "contato@empresa.com", password: "Senha#123", user_metadata: { nome_usuario: "empresa", tem_senha: true } },
  { id: "u-gi", email: "gi.789@alunos.unisagrado.edu.br", password: "Senha#123", user_metadata: { nome_usuario: "gi", tem_senha: true } },
  { id: "u-novo", email: "bia.456@alunos.unisagrado.edu.br", password: null, user_metadata: {} },
];
const db = {
  contas: [
    { id: "u-aluna", tipo: "colaborador", plano: "gratis", plano_ate: null, plano_pedido: null, nome: "", empresa: "", whatsapp: "", cidade: "Bauru, SP", tour_visto_em: null },
    { id: "u-gi", tipo: "colaborador", plano: "gratis", plano_ate: null, plano_pedido: null, nome: "", empresa: "", whatsapp: "", cidade: "Bauru, SP", tour_visto_em: "2026-11-01T00:00:00Z" },
    { id: "u-empresa", tipo: "contratante", plano: "gratis", plano_ate: null, plano_pedido: null, nome: "Empresa", empresa: "Empresa X", whatsapp: "", cidade: "Bauru, SP", tour_visto_em: "2026-11-01T00:00:00Z" },
  ],
  nomes_usuario: [ { id: "u-aluna", nome: "ana" }, { id: "u-empresa", nome: "empresa" }, { id: "u-gi", nome: "gi" } ],
};
const DEFAULTS = { contas: { plano: "gratis", plano_ate: null, plano_pedido: null, nome: "", empresa: "", whatsapp: "", cidade: "Bauru, SP", tour_visto_em: null } };
const tokens = new Map(); // access -> userId
const refresh = new Map();
let failContas = 0; const falhar = {}; const cair = {}; const semLeitura = new Set(); // falhas simuladas (rede ruim, permissão)
function pubUser(u) { return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, user_metadata: u.user_metadata, app_metadata: { provider: "email" }, created_at: "2026-11-01T00:00:00Z", email_confirmed_at: "2026-11-01T00:00:00Z" }; }
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp, iat: exp - 3600, session_id: crypto.randomUUID() })}.c2ln`;
  const rt = crypto.randomUUID();
  tokens.set(access, u.id); refresh.set(rt, u.id);
  return { access_token: access, refresh_token: rt, token_type: "bearer", expires_in: 3600, expires_at: exp, user: pubUser(u) };
}
function who(req) { const a = (req.headers.authorization || "").replace("Bearer ", ""); const id = tokens.get(a); return users.find((u) => u.id === id) || null; }
function send(res, code, body, extra = {}) {
  res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", ...extra });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
function filtros(url) { const f = []; for (const [k, v] of url.searchParams) { if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue; const m = /^(eq|neq|in|is)\.(.*)$/.exec(v); if (m) f.push([k, m[1], m[2]]); } return f; }
function casa(row, f) { return f.every(([k, op, v]) => { const val = row[k]; if (op === "eq") return String(val) === v; if (op === "neq") return String(val) !== v; if (op === "ilike") return String(val ?? "").toLowerCase().includes(v.replace(/[%*]/g, "").toLowerCase()); if (op === "is") return v === "null" ? val == null : String(val) === v; if (op === "in") return v.replace(/[()]/g, "").split(",").map((s) => s.replace(/"/g, "")).includes(String(val)); return true; }); }
const server = http.createServer((req, res) => {
  let corpo = ""; req.on("data", (c) => (corpo += c)); req.on("end", () => {
    const url = new URL(req.url, "http://x");
    const body = corpo ? JSON.parse(corpo) : {};
    log.push(`${req.method} ${url.pathname}${url.search}`);
    if (req.method === "OPTIONS") return send(res, 204);
    const p = url.pathname;
    const alvoCair = p.startsWith("/rest/v1/rpc/") ? "rpc:" + p.split("/").pop() : req.method + ":" + p.split("/").pop();
    if (cair[alvoCair] > 0) { cair[alvoCair]--; return req.socket.destroy(); }
    if (cair["504:" + alvoCair] > 0) { cair["504:" + alvoCair]--; return send(res, 504, { message: "upstream request timeout" }); }
    if (cair["depois:" + alvoCair] > 0) { cair["depois:" + alvoCair]--; const fim = res.end.bind(res); res.end = () => req.socket.destroy(); res.writeHead = () => res; void fim; }
    // Gravação no perfil com login que o servidor não reconhece mais (como o PostgREST: 401).
    const portador = (req.headers.authorization || "").replace("Bearer ", "");
    if (p === "/rest/v1/perfis" && ["PATCH", "POST"].includes(req.method) && portador && portador !== "teste" && !tokens.has(portador))
      return send(res, 401, { code: "PGRST303", message: "JWT expired" });
    if (p === "/__log") return send(res, 200, log.splice(0));
    if (p === "/__state") return send(res, 200, { users, db, tokens: tokens.size });
    if (p === "/__fail") { falhar[url.searchParams.get("t")] = Number(url.searchParams.get("n")); return send(res, 200, {}); }
    // Login vencido no servidor (o navegador ainda acha que vale): tudo=1 também invalida a renovação.
    if (p === "/__expirar") { tokens.clear(); if (url.searchParams.get("tudo")) refresh.clear(); return send(res, 200, {}); }
    // Internet caindo: "METODO:tabela" ou "rpc:funcao" derruba a conexão sem resposta; "depois:rpc:funcao" grava e derruba;
    // "504:METODO:tabela" responde 504 (servidor demorou demais).
    if (p === "/__cair") { cair[url.searchParams.get("t")] = Number(url.searchParams.get("n")); return send(res, 200, {}); }
    // Coluna sem permissão de leitura (ex.: "grant select (formacao)" desfeito por um SQL rodado de novo).
    if (p === "/__semleitura") { const c = url.searchParams.get("c"); if (url.searchParams.get("volta")) semLeitura.delete(c); else semLeitura.add(c); return send(res, 200, {}); }
    if (p === "/__failcontas") { failContas = Number(url.searchParams.get("n")); return send(res, 200, {}); }
    // ---------- auth ----------
    if (p === "/auth/v1/token") {
      const gt = url.searchParams.get("grant_type");
      if (gt === "password") { const u = users.find((x) => x.email === body.email); if (!u || !u.password || u.password !== body.password) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }); return send(res, 200, session(u)); }
      if (gt === "refresh_token") { const id = refresh.get(body.refresh_token); const u = users.find((x) => x.id === id); if (!u) return send(res, 400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }); refresh.delete(body.refresh_token); return send(res, 200, session(u)); }
    }
    if (p === "/auth/v1/user") { const u = who(req); if (!u) return send(res, 401, { msg: "invalid JWT", error_code: "bad_jwt" }); if (req.method === "PUT") { if (body.password) { if (body.password === u.password) return send(res, 422, { error_code: "same_password", msg: "New password should be different from the old password." }); u.password = body.password; } if (body.data) u.user_metadata = { ...u.user_metadata, ...body.data }; } return send(res, 200, pubUser(u)); }
    if (p === "/auth/v1/logout") { const scope = url.searchParams.get("scope") || "global"; const u = who(req); if (u && scope === "global") { for (const [k, v] of tokens) if (v === u.id) tokens.delete(k); } else tokens.delete((req.headers.authorization || "").replace("Bearer ", "")); return send(res, 204); }
    if (p === "/auth/v1/otp" || p === "/auth/v1/recover") return send(res, 200, {});
    if (p === "/__magic") { const u = users.find((x) => x.email === url.searchParams.get("email")); const s = session(u); return send(res, 200, s); }
    // ---------- rpc ----------
    // Vitrine aberta (20261127120000): ligada a não ser que config_site diga o contrário.
    const vitrineAberta = () => !(db.config_site || []).some((c) => c.chave === "vitrine_aberta" && c.valor === false);
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop();
      if (fn === "email_para_login") { const n = db.nomes_usuario.find((r) => r.nome === body.p_usuario); const u = n && users.find((x) => x.id === n.id); return send(res, 200, u && u.password === body.p_senha ? u.email : null); }
      if (fn === "nome_usuario_livre") { const me = who(req); const n = db.nomes_usuario.find((r) => r.nome === body.p_nome); return send(res, 200, !n || (me && n.id === me.id)); }
      // Alertas de vagas por e-mail (20261201160000). Sem o serviço de envio ligado: servico_ligado = false.
      if (fn === "minhas_preferencias_alertas" || fn === "salvar_preferencias_alertas") {
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        db.alertas_preferencias = db.alertas_preferencias || [];
        let a = db.alertas_preferencias.find((x) => x.id === me.id);
        if (fn === "salvar_preferencias_alertas") {
          if (!a) { a = { id: me.id, frequencia: "desligado", exigencia: "combina", token: crypto.randomUUID(), ultimo_envio_em: null }; db.alertas_preferencias.push(a); }
          a.frequencia = body.p_frequencia; a.exigencia = body.p_exigencia;
        }
        return send(res, 200, { frequencia: a ? a.frequencia : "desligado", exigencia: a ? a.exigencia : "combina", ultimo_envio_em: null, servico_ligado: false });
      }
      if (fn === "descadastrar_alertas") {
        const a = (db.alertas_preferencias || []).find((x) => x.token === body.p_token);
        if (a) a.frequencia = "desligado";
        return send(res, 200, !!a);
      }
      if (fn === "salvar_trabalhos") {
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        // Transação: se a gravação falhar, nada muda (POST:trabalhos simula a falha).
        if (falhar["POST:trabalhos"] > 0) { falhar["POST:trabalhos"]--; return send(res, 500, { message: "simulated" }); }
        // Como no banco (SQL 20261113180000): mantém o id dos que já existem e sincroniza os convites de collab.
        const lista = (body.p_trabalhos || []).filter((t) => (t.titulo || "").trim());
        const manter = new Set(lista.map((t) => t.id).filter(Boolean));
        const sai = (db.trabalhos || []).filter((x) => x.perfil_id === me.id && !manter.has(x.id)).map((x) => x.id);
        db.trabalhos = (db.trabalhos || []).filter((x) => !sai.includes(x.id));
        db.collab = (db.collab || []).filter((c) => !sai.includes(c.trabalho_id));
        const ids = lista.map((t, i) => {
          const atual = db.trabalhos.find((x) => x.id === t.id && x.perfil_id === me.id);
          const novo = { ...t, id: atual ? atual.id : crypto.randomUUID(), perfil_id: me.id, ordem: i };
          if (atual) Object.assign(atual, novo); else db.trabalhos.push(novo);
          const marcados = (novo.coautores || []).map((c) => (db.perfis || []).find((p) => p.slug === c.slug)).filter((p) => p && p.id !== me.id).map((p) => p.id);
          db.collab = (db.collab || []).filter((c) => c.trabalho_id !== novo.id || marcados.includes(c.coautor_id));
          for (const pid of marcados) if (!db.collab.some((c) => c.trabalho_id === novo.id && c.coautor_id === pid)) db.collab.push({ trabalho_id: novo.id, coautor_id: pid, status: "pendente", papel: "", criado_em: new Date().toISOString() });
          return novo.id;
        });
        return send(res, 200, ids);
      }
      if (fn === "meus_convites_collab") {
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        return send(res, 200, (db.collab || []).filter((c) => c.coautor_id === me.id && c.status !== "recusado").map((c) => { const t = db.trabalhos.find((x) => x.id === c.trabalho_id) || {}; const d = (db.perfis || []).find((p) => p.id === t.perfil_id) || {}; return { trabalho_id: t.id, titulo: t.titulo, tipo: t.tipo, imagem_url: t.imagem_url || null, status: c.status, papel: c.papel, dono_nome: d.nome, dono_slug: d.slug }; }));
      }
      if (fn === "responder_collab") {
        const me = who(req); const c = (db.collab || []).find((x) => me && x.coautor_id === me.id && x.trabalho_id === body.p_trabalho);
        if (!c) return send(res, 404, { code: "P0002", message: "Esse convite de collab não existe mais" });
        c.status = body.p_aceitar ? "aceito" : "recusado"; c.papel = (body.p_papel || "").trim().slice(0, 200); c.respondido_em = new Date().toISOString();
        return send(res, 200, null);
      }
      if (fn === "collabs_do_perfil") {
        const me = who(req); const p = (db.perfis || []).find((x) => x.slug === body.p_slug && x.publicado);
        if (!p) return send(res, 200, []);
        return send(res, 200, (db.collab || []).filter((c) => c.coautor_id === p.id && c.status === "aceito").map((c) => { const t = db.trabalhos.find((x) => x.id === c.trabalho_id); const d = (db.perfis || []).find((x) => x.id === t.perfil_id); return { t, d, c }; }).filter(({ d }) => d && d.publicado && (me || (p.link_publico && d.link_publico))).map(({ t, d, c }) => ({ ...t, papel: c.papel, dono_nome: d.nome, dono_slug: d.slug })));
      }
      if (fn === "vitrine_publica") {
        if (!vitrineAberta()) return send(res, 200, null);
        return send(res, 200, (db.perfis || []).filter((r) => r.publicado).sort((a, b) => (b.criado_em || "").localeCompare(a.criado_em || "") || String(a.id).localeCompare(String(b.id))).map((p) => {
          const { whatsapp: _w, email_contato: _e, curriculo_url: _c, certificados: _ce, links: _l, experiencias: _x, ...seguro } = p;
          return { ...seguro, trabalhos: (db.trabalhos || []).filter((t) => t.perfil_id === p.id) };
        }));
      }
      if (fn === "portfolio_publico") {
        const p = (db.perfis || []).find((r) => r.slug === body.p_slug && r.publicado && (r.link_publico || vitrineAberta()));
        if (!p) return send(res, 200, null);
        const { whatsapp: _w, email_contato: _e, curriculo_url: _c, certificados: _ce, links: _l, experiencias: _x, ...seguro } = p;
        return send(res, 200, { ...seguro, trabalhos: (db.trabalhos || []).filter((t) => t.perfil_id === p.id) });
      }
      if (fn === "registrar_visita") { db.visitas = (db.visitas || 0) + 1; return send(res, 200, null); }
      if (fn === "minhas_estatisticas") {
        const me = who(req); if (!me) return send(res, 200, null);
        const premium = (db.contas || []).some((c) => c.id === me.id && c.plano === "premium");
        return send(res, 200, { premium, visitas_30: db.visitas || 0, visitas_7: premium ? db.visitas || 0 : null, visitas_contratantes_30: premium ? 0 : null, visitas_total: premium ? db.visitas || 0 : null, salvos: premium ? 0 : null, interesses: (db.interesses || []).filter((i) => i.perfil_id === me.id).length, convites: (db.convites || []).filter((c) => c.perfil_id === me.id).length });
      }
      // ---- Candidaturas (20261201170000): status só muda por funções, e só o dono da vaga.
      if (fn === "minhas_candidaturas") {
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        return send(res, 200, (db.interesses || []).filter((i) => i.perfil_id === me.id).map((i) => { const o = (db.oportunidades || []).find((x) => x.id === i.oportunidade_id) || {}; return { oportunidade_id: o.id, titulo: o.titulo, empresa: o.empresa, tipo: o.tipo, servico: o.servico, cidade: o.cidade, contato: o.status === "aprovada" ? o.contato : "", vaga_no_mural: o.status === "aprovada", status: i.status || "enviada", resultado: i.resultado || null, criado_em: i.criado_em || new Date().toISOString(), status_em: i.status_em || new Date().toISOString(), novidade: !!i.novidade }; }));
      }
      if (fn === "ver_minhas_candidaturas") { const me = who(req); for (const i of (db.interesses || [])) if (me && i.perfil_id === me.id) i.novidade = false; return send(res, 200, null); }
      if (fn === "abrir_candidatos") {
        const me = who(req); const o = (db.oportunidades || []).find((x) => x.id === body.p_vaga && me && x.autor_id === me.id);
        if (!o) return send(res, 404, { code: "P0002", message: "Vaga não encontrada" });
        const lista = (db.interesses || []).filter((i) => i.oportunidade_id === o.id);
        for (const i of lista) if ((i.status || "enviada") === "enviada") { i.status = "vista"; i.novidade = true; }
        return send(res, 200, lista.map((i) => { const p = (db.perfis || []).find((x) => x.id === i.perfil_id); return p && p.publicado ? { perfil_id: p.id, nome: p.nome, slug: p.slug, curso: p.curso, semestre: p.semestre, status: i.status, resultado: i.resultado || null, criado_em: i.criado_em || "", status_em: i.status_em || "" } : null; }).filter(Boolean));
      }
      if (fn === "mudar_candidatura") {
        const me = who(req); const o = (db.oportunidades || []).find((x) => x.id === body.p_vaga && me && x.autor_id === me.id);
        if (!o) return send(res, 404, { code: "P0002", message: "Vaga não encontrada" });
        if (body.p_status === "encerrada" && !["selecionada", "nao_selecionada", "vaga_encerrada"].includes(body.p_resultado)) return send(res, 400, { code: "P0001", message: "Escolha como a candidatura terminou" });
        const i = (db.interesses || []).find((x) => x.oportunidade_id === o.id && x.perfil_id === body.p_perfil);
        if (!i) return send(res, 404, { code: "P0002", message: "Candidatura não encontrada" });
        i.status = body.p_status; i.resultado = body.p_status === "encerrada" ? body.p_resultado : null; i.status_em = new Date().toISOString(); i.novidade = true;
        return send(res, 200, null);
      }
      if (fn === "responder_convite") {
        const me = who(req); const c = (db.convites || []).find((x) => x.id === body.p_id && me && x.perfil_id === me.id);
        if (!c) return send(res, 404, { code: "P0002", message: "Convite não encontrado" });
        c.status = body.p_aceitar ? "aceito" : "recusado";
        if (body.p_aceitar) { db.interesses ??= []; if (!db.interesses.some((i) => i.oportunidade_id === c.oportunidade_id && i.perfil_id === c.perfil_id)) db.interesses.push({ oportunidade_id: c.oportunidade_id, perfil_id: c.perfil_id }); }
        return send(res, 200, null);
      }
      if (fn === "mudar_estagio") {
        const me = who(req); const e = (db.estagios || []).find((x) => x.id === body.p_id);
        if (!e || !me || ![e.perfil_id, e.contratante_id].includes(me.id)) return send(res, 404, { code: "P0002", message: "Estágio não encontrado" });
        const a = body.p_acao, aluno = me.id === e.perfil_id, ativo = e.status === "aceito", agora = new Date().toISOString();
        if (a === "aceitar" && e.status === "proposto" && aluno) { e.status = "aceito"; e.aceito_em = agora; }
        else if (a === "recusar" && e.status === "proposto" && aluno) e.status = "recusado";
        else if (a === "cancelar" && e.status === "proposto" && !aluno) e.status = "cancelado";
        else if (a === "encerrar" && ativo) { e.status = "encerrado"; e.encerrado_em = agora; }
        else if (a === "relatorio" && ativo && !aluno) e.relatorio_em = agora;
        else if (a === "assinei" && ativo) e[aluno ? "termo_aluno_em" : "termo_empresa_em"] = agora;
        else if (a === "desfazer_assinatura" && ativo) e[aluno ? "termo_aluno_em" : "termo_empresa_em"] = null;
        else if (a === "faculdade_assinou" && ativo) e.termo_instituicao_em = agora;
        else if (a === "desfazer_faculdade" && ativo) e.termo_instituicao_em = null;
        else return send(res, 400, { code: "P0001", message: "Essa mudança não é possível agora" });
        return send(res, 200, e.status);
      }
      if (fn === "confirmar_horas") {
        const me = who(req); const h = (db.estagio_horas || []).find((x) => x.id === body.p_id);
        const e = h && (db.estagios || []).find((x) => x.id === h.estagio_id);
        if (!e || !me || e.contratante_id !== me.id) return send(res, 404, { code: "P0002", message: "Semana não encontrada" });
        h.confirmado_em = body.p_confirmar ? new Date().toISOString() : null; return send(res, 200, null);
      }
      if (fn === "mudar_combinado") {
        const me = who(req); const c = (db.combinados || []).find((x) => x.id === body.p_id);
        if (!c || !me || ![c.perfil_id, c.contratante_id].includes(me.id)) return send(res, 404, { code: "P0002", message: "Combinado não encontrado" });
        const a = body.p_acao, aluno = me.id === c.perfil_id;
        const novo = a === "aceitar" && c.status === "proposto" && aluno ? "aceito" : a === "recusar" && c.status === "proposto" && aluno ? "recusado" : a === "cancelar" && c.status === "proposto" && !aluno ? "cancelado" : a === "concluir" && c.status === "aceito" && !aluno ? "concluido" : a === "pausar" && c.status === "aceito" && aluno ? "pausado" : a === "retomar" && c.status === "pausado" && aluno ? "aceito" : null;
        if (!novo) return send(res, 400, { code: "P0001", message: "Essa mudança não é possível agora" });
        c.status = novo; return send(res, 200, novo);
      }
      if (fn === "contatos_das_vagas") {
        // Contato da vaga: dono, equipe, candidato ou convidado (como no banco).
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        const equipe = (db.equipe || []).some((e) => e.id === me.id);
        return send(res, 200, (db.oportunidades || []).filter((o) => (body.p_ids || []).includes(o.id) && (equipe || o.autor_id === me.id
          || (db.interesses || []).some((i) => i.oportunidade_id === o.id && i.perfil_id === me.id)
          || (db.convites || []).some((c) => c.oportunidade_id === o.id && c.perfil_id === me.id))).map((o) => ({ id: o.id, contato: o.contato || "" })));
      }
      if (fn === "apoiadores_publicados") {
        // Ids dos portfólios publicados cujo dono tem Premium (só para o selo "Em destaque").
        const me = who(req); if (!me) return send(res, 200, []);
        return send(res, 200, (db.perfis || []).filter((p) => p.publicado && (db.contas || []).some((c) => c.id === p.id && c.plano === "premium")).map((p) => p.id));
      }
      if (fn === "contatos_perfis") {
        // Contratante com aprovada_em = null está em análise: só vê os próprios (nenhum).
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        const conta = (db.contas || []).find((c) => c.id === me.id);
        const pode = !(conta && conta.tipo === "contratante" && conta.aprovada_em === null) || (db.equipe || []).some((e) => e.id === me.id);
        return send(res, 200, (db.perfis || []).filter((r) => (body.p_ids || []).includes(r.id) && (r.id === me.id || pode))
          .map((r) => ({ id: r.id, whatsapp: r.whatsapp || "", email_contato: r.email_contato || "", curriculo_url: r.curriculo_url || null, certificados: r.certificados || [], links: r.links || {}, experiencias: r.experiencias || [] })));
      }
      // ---- Segurança das pessoas (12/11 à tarde)
      if (fn === "aceitar_termos") { const me = who(req); const c = (db.contas || []).find((x) => me && x.id === me.id); if (c) { c.termos_aceitos_em = new Date().toISOString(); c.termos_versao = body.p_versao; } return send(res, 200, null); }
      if (fn === "meus_pedidos_de_defesa") { const me = who(req); return send(res, 200, (db.ocorrencias || []).filter((o) => me && o.alvo_id === me.id && o.tipo === "denuncia" && o.resumo_defesa).map((o) => ({ id: o.id, categoria: o.categoria, resumo_defesa: o.resumo_defesa, titulo_combinado: o.contexto || ((db.combinados || []).find((c) => c.id === o.combinado_id) || {}).titulo || "Combinado", defesa: o.defesa, defesa_em: o.defesa_em, status: o.status }))); }
      if (fn === "enviar_defesa") { const me = who(req); const o = (db.ocorrencias || []).find((x) => x.id === body.p_id && me && x.alvo_id === me.id && x.status === "aguardando_defesa"); if (!o) return send(res, 404, { code: "P0002", message: "Esse pedido de defesa não está aberto" }); o.defesa = body.p_texto; o.defesa_em = new Date().toISOString(); o.status = "em_analise"; return send(res, 200, null); }
      if (fn === "equipe_ocorrencia") {
        const me = who(req); if (!me || !(db.equipe || []).some((e) => e.id === me.id)) return send(res, 400, { code: "42501", message: "Só para a equipe" });
        const o = (db.ocorrencias || []).find((x) => x.id === body.p_id); if (!o) return send(res, 404, { code: "P0002", message: "Ocorrência não encontrada" });
        if (body.p_acao === "analisar") o.status = "em_analise";
        if (body.p_acao === "pedir_defesa") { o.status = "aguardando_defesa"; o.resumo_defesa = body.p_texto; }
        if (body.p_acao === "decidir") {
          o.status = body.p_decisao === "arquivada" ? "arquivada" : "resolvida"; o.decisao = body.p_decisao; o.decisao_texto = body.p_texto || ""; o.decidida_em = new Date().toISOString();
          const alvo = (db.contas || []).find((c) => c.id === (body.p_decisao === "ma_fe" ? o.autor_id : o.alvo_id));
          if (alvo && body.p_decisao === "suspensao") alvo.suspensa_ate = new Date(Date.now() + 30 * 86400000).toISOString();
          if (alvo && body.p_decisao === "banimento") alvo.suspensa_ate = "infinity";
        }
        db.ocorrencias_historico ??= []; db.ocorrencias_historico.push({ id: db.ocorrencias_historico.length + 1, ocorrencia_id: o.id, quem: me.id, acao: body.p_acao, texto: body.p_texto || "", em: new Date().toISOString() });
        return send(res, 200, null);
      }
      if (fn === "equipe_tirar_suspensao") { const c = (db.contas || []).find((x) => x.id === body.p_id); if (c) c.suspensa_ate = null; return send(res, 200, null); }
      if (fn === "responder_avaliacao") { const me = who(req); const a = (db.avaliacoes || []).find((x) => x.id === body.p_id && me && x.alvo_id === me.id && !x.resposta); if (!a) return send(res, 404, { code: "P0002", message: "Não dá para responder essa avaliação" }); a.resposta = body.p_texto; return send(res, 200, null); }
      // ---- Pesquisa de satisfação (20261130180000)
      if (fn === "retirar_depoimento") { const me = who(req); const r = (db.pesquisas_satisfacao || []).find((x) => me && x.id === body.p_id && x.autor_id === me.id); if (!r) return send(res, 404, { code: "P0002", message: "Resposta não encontrada" }); r.autoriza_depoimento = false; r.publicado_em = null; return send(res, 200, null); }
      if (fn === "equipe_publicar_depoimento") {
        const me = who(req); if (!me || !(db.equipe || []).some((e) => e.id === me.id)) return send(res, 400, { code: "42501", message: "Só para a equipe" });
        const r = (db.pesquisas_satisfacao || []).find((x) => x.id === body.p_id && (!body.p_publicar || (x.autoriza_depoimento && x.comentario)));
        if (!r) return send(res, 400, { code: "P0001", message: "Esse comentário não foi autorizado como depoimento" });
        r.publicado_em = body.p_publicar ? new Date().toISOString() : null; return send(res, 200, null);
      }
      if (fn === "depoimentos_publicos") {
        return send(res, 200, (db.pesquisas_satisfacao || []).filter((x) => x.autoriza_depoimento && x.publicado_em && x.comentario).map((x) => {
          const c = (db.contas || []).find((k) => k.id === x.autor_id) || {}; const pf = (db.perfis || []).find((k) => k.id === x.autor_id) || {};
          const autor = x.tipo_conta === "contratante" ? (x.assinatura === "nome" && (c.empresa || c.nome) ? c.empresa || c.nome : "Contratante" + (c.cidade ? ", " + c.cidade : "")) : (x.assinatura === "nome" && pf.nome ? pf.nome + (pf.curso ? ", " + pf.curso : "") : "Estudante" + (pf.curso ? " de " + pf.curso : " da UNISAGRADO"));
          return { texto: x.comentario, autor };
        }));
      }
      // Novidades do app (20261201190000): só publicadas e com data até hoje, sem o campo "publicada".
      if (fn === "novidades_publicas") {
        const hoje = new Date().toISOString().slice(0, 10);
        return send(res, 200, (db.novidades || []).filter((x) => x.publicada && x.data <= hoje).sort((a, b) => (a.data === b.data ? (a.criado_em < b.criado_em ? 1 : -1) : a.data < b.data ? 1 : -1)).map((x) => ({ id: x.id, data: x.data, titulo: x.titulo, texto: x.texto, para: x.para, link_href: x.link_href, link_rotulo: x.link_rotulo })));
      }
      if (fn === "parceiras_publicas") {
        return send(res, 200, (db.empresas_parceiras || []).filter((x) => x.autorizado).sort((a, b) => a.ordem - b.ordem).map((x) => ({ nome: x.nome, logo_url: x.logo_url, depoimento: x.depoimento, depoimento_autor: x.depoimento_autor })));
      }
      // ---- Mensagens (20261201160000): mesmas regras do banco
      if (/^(iniciar_conversa|enviar_mensagem|minhas_conversas|ler_conversa|mensagens_nao_lidas|bloquear_na_conversa)$/.test(fn)) {
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        db.conversas ??= []; db.mensagens ??= []; db.bloqueios ??= [];
        const conta = (db.contas || []).find((c) => c.id === me.id) || {};
        const bloq = (a, b) => db.bloqueios.some((x) => (x.quem_id === a && x.bloqueado_id === b) || (x.quem_id === b && x.bloqueado_id === a));
        const erro = (m) => send(res, 400, { code: "P0001", message: m });
        const minha = (c) => c && [c.contratante_id, c.aluno_id].includes(me.id);
        const lida = (c) => (c.contratante_id === me.id ? c.lida_contratante_em : c.lida_aluno_em) || "";
        const nome = (c) => c.contratante_id === me.id ? ((db.perfis || []).find((p) => p.id === c.aluno_id) || {}).nome || "Aluno" : ((db.contas || []).find((k) => k.id === c.contratante_id) || {}).empresa || "Contratante";
        const enviar = (c, texto) => {
          const t = (texto || "").trim();
          if (conta.suspensa_ate) return send(res, 400, { code: "42501", message: "Conta suspensa pela equipe do Fólium" });
          if (bloq(c.contratante_id, c.aluno_id)) return erro("Conversa indisponivel");
          if (!t || t.length > 2000) return erro("Mensagem vazia ou longa demais");
          const doC = db.mensagens.filter((m) => m.conversa_id === c.id && m.autor_id === c.contratante_id).length;
          if (me.id === c.contratante_id && !db.mensagens.some((m) => m.conversa_id === c.id && m.autor_id === c.aluno_id) && doC >= 3) return erro("Espere a resposta");
          const m = { id: db.mensagens.length + 1, conversa_id: c.id, autor_id: me.id, texto: t, criada_em: new Date().toISOString() };
          db.mensagens.push(m); c.ultima_em = m.criada_em;
          if (me.id === c.contratante_id) c.lida_contratante_em = m.criada_em; else c.lida_aluno_em = m.criada_em;
          return m;
        };
        if (fn === "iniciar_conversa") {
          const ok = conta.tipo === "contratante" && conta.aprovada_em;
          if (!ok) return send(res, 400, { code: "42501", message: "Só contratantes aprovados começam conversa" });
          if (!(db.perfis || []).some((p) => p.id === body.p_aluno && p.publicado)) return send(res, 400, { code: "P0002", message: "Portfólio não encontrado" });
          if (bloq(me.id, body.p_aluno)) return erro("Conversa indisponivel");
          let c = db.conversas.find((x) => x.contratante_id === me.id && x.aluno_id === body.p_aluno);
          if (!c) { c = { id: "cv" + (db.conversas.length + 1), contratante_id: me.id, aluno_id: body.p_aluno, oportunidade_id: body.p_oportunidade || null, criada_em: new Date().toISOString(), ultima_em: new Date().toISOString(), lida_contratante_em: new Date().toISOString(), lida_aluno_em: null }; db.conversas.push(c); }
          const m = enviar(c, body.p_texto); if (!m) return; return send(res, 200, c.id);
        }
        if (fn === "enviar_mensagem") {
          const c = db.conversas.find((x) => x.id === body.p_conversa); if (!minha(c)) return send(res, 404, { code: "P0002", message: "Conversa não encontrada" });
          const m = enviar(c, body.p_texto); if (!m) return; return send(res, 200, { id: m.id, minha: true, texto: m.texto, criada_em: m.criada_em });
        }
        if (fn === "ler_conversa") {
          const c = db.conversas.find((x) => x.id === body.p_conversa); if (!minha(c)) return send(res, 404, { code: "P0002", message: "Conversa não encontrada" });
          const agora = new Date().toISOString(); if (c.contratante_id === me.id) c.lida_contratante_em = agora; else c.lida_aluno_em = agora;
          return send(res, 200, db.mensagens.filter((m) => m.conversa_id === c.id).map((m) => ({ id: m.id, minha: m.autor_id === me.id, texto: m.texto, criada_em: m.criada_em })));
        }
        if (fn === "mensagens_nao_lidas") return send(res, 200, db.conversas.filter(minha).reduce((n, c) => n + db.mensagens.filter((m) => m.conversa_id === c.id && m.autor_id !== me.id && m.criada_em > lida(c)).length, 0));
        if (fn === "bloquear_na_conversa") {
          const c = db.conversas.find((x) => x.id === body.p_conversa); if (!minha(c)) return send(res, 404, { code: "P0002", message: "Conversa não encontrada" });
          const outro = c.contratante_id === me.id ? c.aluno_id : c.contratante_id;
          db.bloqueios = db.bloqueios.filter((x) => !(x.quem_id === me.id && x.bloqueado_id === outro));
          if (body.p_bloquear) db.bloqueios.push({ quem_id: me.id, bloqueado_id: outro });
          return send(res, 200, null);
        }
        // minhas_conversas
        return send(res, 200, db.conversas.filter(minha).sort((a, b) => b.ultima_em.localeCompare(a.ultima_em)).map((c) => {
          const souC = c.contratante_id === me.id, ms = db.mensagens.filter((m) => m.conversa_id === c.id), u = ms[ms.length - 1], outro = souC ? c.aluno_id : c.contratante_id;
          const p = (db.perfis || []).find((x) => x.id === c.aluno_id) || {};
          return { id: c.id, sou_contratante: souC, outro_id: outro, outro_nome: nome(c), outro_slug: souC ? p.slug || null : null, outro_foto: null, vaga_titulo: null,
            ultima_texto: u ? u.texto : null, ultima_minha: u ? u.autor_id === me.id : null, ultima_em: c.ultima_em,
            nao_lidas: ms.filter((m) => m.autor_id !== me.id && m.criada_em > lida(c)).length, bloqueei: db.bloqueios.some((x) => x.quem_id === me.id && x.bloqueado_id === outro),
            pode_escrever: !bloq(c.contratante_id, c.aluno_id) && !conta.suspensa_ate,
            espera_resposta: souC && !ms.some((m) => m.autor_id === c.aluno_id) && ms.filter((m) => m.autor_id === c.contratante_id).length >= 3 };
        }));
      }
      if (fn === "eh_equipe") { const me = who(req); return send(res, 200, !!me && (db.equipe || []).some((e) => e.id === me.id)); }
      if (fn === "equipe_contas") {
        const me = who(req); if (!me || !(db.equipe || []).some((e) => e.id === me.id)) return send(res, 400, { code: "42501", message: "Só para a equipe" });
        return send(res, 200, (db.contas || []).map((c) => ({ ...c, email: (users.find((u) => u.id === c.id) || {}).email || "" })));
      }
      if (fn === "excluir_minha_conta") {
        const me = who(req); if (!me) return send(res, 401, { message: "JWT expired" });
        users.splice(users.indexOf(me), 1);
        for (const t of ["perfis", "contas", "nomes_usuario"]) db[t] = (db[t] || []).filter((r) => r.id !== me.id);
        db.trabalhos = (db.trabalhos || []).filter((r) => r.perfil_id !== me.id);
        for (const [k, v] of tokens) if (v === me.id) tokens.delete(k);
        return send(res, 200, null);
      }
      return send(res, 200, null);
    }
    // ---------- tabelas ----------
    if (p.startsWith("/rest/v1/")) {
      const t = p.split("/").pop(); db[t] ??= []; const rows = db[t]; const f = filtros(url);
      const objeto = (req.headers.accept || "").includes("vnd.pgrst.object");
      // Ordem como no PostgREST (?order=col.desc,col2.asc): sem isso, o simulado devolvia na ordem de inserção
      // e escondia bugs de ordenação (ex.: Talentos por atualizado_em, 01/12).
      const ordem = (url.searchParams.get("order") || "").split(",").filter(Boolean).map((o) => { const [c, d] = o.split("."); return [c, d === "desc" ? -1 : 1]; });
      const ordenar = (lista) => (ordem.length ? [...lista].sort((a, b) => { for (const [c, d] of ordem) { const x = a[c] ?? "", y = b[c] ?? ""; if (x < y) return -d; if (x > y) return d; } return 0; }) : lista);
      // Gatilho tocar_atualizado_em (inicial.sql): todo insert/update em perfis marca atualizado_em.
      if (t === "perfis" && (req.method === "POST" || req.method === "PATCH")) { const agora = new Date().toISOString(); for (const b of (Array.isArray(body) ? body : [body])) { if (!b) continue; b.atualizado_em = agora; if (req.method === "POST") b.criado_em ??= agora; } }
      const volta = (lista0, jaOrdenada = false) => { const lista = jaOrdenada ? lista0 : ordenar(lista0); if (objeto) { if (lista.length !== 1) return send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" }); return send(res, 200, lista[0]); } return send(res, 200, lista, { "content-range": `0-${Math.max(0, lista.length - 1)}/${lista.length}` }); };
      if (falhar["POST:" + t] > 0 && req.method === "POST") { falhar["POST:" + t]--; return send(res, 500, { message: "simulated" }); }
      if (req.method === "GET" && t === "perfis" && [...semLeitura].some((c) => new RegExp(`(^|[ ,])${c}([ ,]|$)`).test(url.searchParams.get("select") || ""))) return send(res, 401, { code: "42501", message: "permission denied for table perfis" });
      if (falhar[t] > 0 && req.method === "GET") { falhar[t]--; return send(res, 500, { message: "simulated" }); }
      // Favoritos (20261201160000): só contratante Premium vê, adiciona e anota; tirar sempre pode.
      if (t === "salvos") {
        const me = who(req); const conta = me && (db.contas || []).find((c) => c.id === me.id);
        const premium = !!conta && conta.tipo === "contratante" && conta.plano === "premium";
        if (!me) return send(res, 401, { message: "JWT expired" });
        if (req.method === "GET") return volta(premium ? rows.filter((r) => r.contratante_id === me.id && casa(r, f)) : []);
        if (req.method === "POST" && !premium) return send(res, 403, { code: "42501", message: "new row violates row-level security policy for table \"salvos\"" });
        if (req.method === "PATCH" && !premium) return send(res, 204);
        if (req.method === "POST") { for (const b of (Array.isArray(body) ? body : [body])) { b.criado_em ??= new Date().toISOString(); b.nota ??= ""; } }
        if (req.method === "DELETE") { db[t] = rows.filter((r) => !(r.contratante_id === me.id && casa(r, f))); return send(res, 204); }
      }
      if (req.method === "GET" && t === "oportunidades" && /interesses\(count\)/.test(url.searchParams.get("select") || "")) return volta(rows.filter((r) => casa(r, f)).map((r) => ({ ...r, interesses: [{ count: (db.interesses || []).filter((i) => i.oportunidade_id === r.id).length }] })));
      if (req.method === "GET" && t === "perfis" && /trabalhos(!\w+)?\(/.test(url.searchParams.get("select") || "")) { const colsSel = (url.searchParams.get("select") || "").split(",").map((c) => c.trim().replace(/\(.*$/, "").replace(/!.*$/, "")); const l = ordenar(rows.filter((r) => casa(r, f))).map((r) => { const o = { trabalhos: (db.trabalhos || []).filter((x) => x.perfil_id === r.id) }; for (const c of colsSel) if (c in r) o[c] = r[c]; return colsSel.includes("*") ? { ...r, ...o } : o; }); return volta(l, true); }
      if (t === "interesses" && req.method === "POST" && !(db.perfis || []).some((x) => x.id === body.perfil_id)) return send(res, 409, { code: "23503", message: "insert or update on table \"interesses\" violates foreign key constraint" });
      if (req.method === "GET" || req.method === "HEAD") { if (t === "contas" && failContas > 0) { failContas--; return send(res, 500, { message: "simulated network error" }); } return volta(rows.filter((r) => casa(r, f))); }
      if (req.method === "POST" && t === "ocorrencias") {
        const me = who(req);
        for (const b of (Array.isArray(body) ? body : [body])) {
          // Antes do combinado (14/11): convite, vaga ou portfólio. Mesmas regras do gatilho preencher_ocorrencia.
          if (!b.combinado_id) {
            const conta = me && (db.contas || []).find((x) => x.id === me.id);
            let alvo = null, lado = "", contexto = "";
            const cv = b.conversa_id && (db.conversas || []).find((x) => x.id === b.conversa_id);
            const v = !cv && b.convite_id && (db.convites || []).find((x) => x.id === b.convite_id);
            const o = !v && b.oportunidade_id && (db.oportunidades || []).find((x) => x.id === b.oportunidade_id && x.status === "aprovada");
            if (cv && me && [cv.aluno_id, cv.contratante_id].includes(me.id)) { lado = me.id === cv.aluno_id ? "aluno" : "contratante"; alvo = lado === "aluno" ? cv.contratante_id : cv.aluno_id; contexto = "Conversa por mensagem"; b.origem = "conversa"; b.trecho_conversa = (db.mensagens || []).filter((m) => m.conversa_id === cv.id).slice(-50).map((m) => ({ de: m.autor_id === cv.aluno_id ? "aluno" : "contratante", texto: m.texto, em: m.criada_em })); }
            else if (v && me && [v.perfil_id, v.contratante_id].includes(me.id)) { lado = me.id === v.perfil_id ? "aluno" : "contratante"; alvo = lado === "aluno" ? v.contratante_id : v.perfil_id; contexto = "Convite"; }
            else if (o && conta?.tipo === "colaborador") { lado = "aluno"; alvo = o.autor_id; contexto = `Vaga “${o.titulo}”`; }
            else if (!b.convite_id && !b.oportunidade_id && conta?.tipo === "contratante" && conta.aprovada_em && (db.perfis || []).some((p) => p.id === b.alvo_id && p.publicado)) { lado = "contratante"; alvo = b.alvo_id; contexto = "Portfólio"; }
            if (!alvo || b.tipo !== "denuncia" || alvo === me.id) return send(res, 400, { code: "P0002", message: "Não encontrado" });
            if ((db.ocorrencias || []).some((x) => x.autor_id === me.id && x.alvo_id === alvo && ["aberta", "em_analise", "aguardando_defesa"].includes(x.status))) return send(res, 400, { code: "P0001", message: "Denuncia repetida" });
            Object.assign(b, { autor_id: me.id, alvo_id: alvo, autor_lado: lado, contexto, urgente: false, status: "aberta", criada_em: new Date().toISOString(), prazo_em: new Date(Date.now() + 7 * 86400000).toISOString(), resumo_defesa: "", defesa: "", defesa_em: null, decisao: null, decisao_texto: "", sigilo: true });
            continue;
          }
          const c = (db.combinados || []).find((x) => x.id === b.combinado_id);
          if (!c || !me || ![c.perfil_id, c.contratante_id].includes(me.id) || (b.tipo === "ajuda" && me.id !== c.perfil_id)) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
          Object.assign(b, { autor_id: me.id, alvo_id: me.id === c.perfil_id ? c.contratante_id : c.perfil_id, autor_lado: me.id === c.perfil_id ? "aluno" : "contratante", urgente: b.tipo === "ajuda", status: "aberta", criada_em: new Date().toISOString(), prazo_em: new Date(Date.now() + (b.tipo === "ajuda" ? 1 : 7) * 86400000).toISOString(), resumo_defesa: "", defesa: "", defesa_em: null, decisao: null, decisao_texto: "", sigilo: true });
          if (b.tipo === "ajuda" && b.pausou_combinado && c.status === "aceito") c.status = "pausado";
        }
      }
      if ((req.method === "POST" || req.method === "PATCH") && t === "empresas_parceiras") {
        // Só a equipe escreve; o gatilho do banco preenche a data da autorização.
        const me = who(req);
        if (!me || !(db.equipe || []).some((e) => e.id === me.id)) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
        if (req.method === "POST") { const b = Array.isArray(body) ? body[0] : body; b.autorizado_em = b.autorizado ? new Date().toISOString() : null; b.criado_em = new Date().toISOString(); b.ordem = b.ordem ?? 0; }
        else if (body.autorizado === false) body.autorizado_em = null;
      }
      if (t === "novidades") {
        // Tabela fechada: só a equipe lê e escreve (o público usa novidades_publicas). Link só interno, como o check do banco.
        // Sem cabeçalho de login = o próprio teste preparando dados (como rodar SQL direto no banco).
        const me = who(req); const preparo = !req.headers.authorization;
        if (!preparo && (!me || !(db.equipe || []).some((e) => e.id === me.id))) return req.method === "GET" ? volta([]) : send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
        if (req.method === "POST" || req.method === "PATCH") {
          for (const b of (Array.isArray(body) ? body : [body])) {
            if (b.link_href && (!/^\/[A-Za-z0-9/_?=&#.-]*$/.test(b.link_href) || b.link_href.startsWith("//"))) return send(res, 400, { code: "23514", message: "violates check constraint novidades_link_href_check" });
            if (req.method === "POST") b.criado_em = new Date().toISOString();
          }
        }
      }
      if (req.method === "POST" && t === "pesquisas_satisfacao") {
        // Como o gatilho preparar_pesquisa_satisfacao: tipo vem da conta, nada nasce publicado, 1 a cada 30 dias.
        const me = who(req); const b = Array.isArray(body) ? body[0] : body;
        const conta = me && (db.contas || []).find((c) => c.id === me.id);
        if (!me || b.autor_id !== me.id) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
        if (!conta) return send(res, 400, { code: "42501", message: "Pesquisa só para alunos e contratantes" });
        if (rows.some((r) => r.autor_id === me.id && Date.now() - new Date(r.criado_em).getTime() < 30 * 86400000)) return send(res, 400, { code: "P0001", message: "Pesquisa ja respondida" });
        Object.assign(b, { tipo_conta: conta.tipo, publicado_em: null, criado_em: new Date().toISOString(), comentario: (b.comentario || "").trim() });
        if (!b.comentario) b.autoriza_depoimento = false;
      }
      if (req.method === "POST" && t === "estagios") { const me = who(req); const conta = me && (db.contas || []).find((c) => c.id === me.id); for (const b of (Array.isArray(body) ? body : [body])) { if (!me || !conta || conta.tipo !== "contratante") return send(res, 403, { code: "42501", message: "new row violates row-level security policy" }); Object.assign(b, { contratante_id: me.id, contratante_nome: conta.empresa || "Empresa", status: "proposto", criado_em: new Date().toISOString(), termo_aluno_em: null, termo_empresa_em: null, termo_instituicao_em: null, relatorio_em: null, aceito_em: null, encerrado_em: null }); } }
      if (req.method === "POST" && t === "estagio_horas") { const b = Array.isArray(body) ? body[0] : body; if (rows.some((r) => r.estagio_id === b.estagio_id && r.semana === b.semana)) return send(res, 409, { code: "23505", message: "duplicate key" }); Object.assign(b, { criado_em: new Date().toISOString(), confirmado_em: null }); }
      if (req.method === "POST" && (t === "convites" || t === "combinados" || t === "avaliacoes")) { const me = who(req); for (const b of (Array.isArray(body) ? body : [body])) { if (t === "avaliacoes") { b.autor_id = me && me.id; b.autor_nome = ((db.contas || []).find((c) => c.id === b.autor_id) || {}).empresa || ((db.perfis || []).find((p) => p.id === b.autor_id) || {}).nome || "Usuário"; b.criado_em = new Date().toISOString(); } else { b.contratante_id = me && me.id; b.status = t === "convites" ? "enviado" : "proposto"; b.criado_em = new Date().toISOString(); if (t === "combinados") b.contratante_nome = ((db.contas || []).find((c) => c.id === b.contratante_id) || {}).empresa || "Contratante"; } } }
      if (req.method === "POST") { const novos = (Array.isArray(body) ? body : [body]).map((b) => { const oc = url.searchParams.get("on_conflict") || "id"; const ex = rows.find((r) => b[oc] !== undefined && r[oc] === b[oc]); if (ex) { if ((req.headers.prefer || "").includes("merge-duplicates")) { Object.assign(ex, b); return ex; } return null; } const n = { ...(DEFAULTS[t] || {}), id: b.id ?? crypto.randomUUID(), ...b }; rows.push(n); return n; }); if (novos.includes(null)) return send(res, 409, { code: "23505", message: "duplicate key" }); return (req.headers.prefer || "").includes("return=representation") ? volta(novos) : send(res, 201); }
      if (req.method === "PATCH") { const alvo = rows.filter((r) => casa(r, f)); alvo.forEach((r) => Object.assign(r, body)); return (req.headers.prefer || "").includes("return=representation") ? volta(alvo) : send(res, 204); }
      if (req.method === "DELETE") { db[t] = rows.filter((r) => !casa(r, f)); return send(res, 204); }
    }
    if (p.startsWith("/storage/v1/")) return send(res, 200, req.method === "POST" && p.includes("/sign/") ? { signedURL: "/x" } : []);
    send(res, 404, { msg: "not mocked " + p });
  });
});
server.listen(PORT, () => console.log("mock on", PORT));
