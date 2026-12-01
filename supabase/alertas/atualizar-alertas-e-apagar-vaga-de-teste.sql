-- Fólium: ajustes dos alertas (01/12/2026): teto de 3 e-mails por semana no diário, pausa de quem não entra há 60 dias
-- e remoção da vaga de teste. É o arquivo completo dos alertas (pode rodar de novo sem problema; não mexe nas escolhas
-- das pessoas, nos segredos do Vault nem liga ou desliga o agendamento). Rode no SQL Editor, sem texto selecionado.

-- Fólium: alertas de vagas por e-mail (30/11/2026).
--
-- Regra da Duda: só manda o que COMBINA COM O PERFIL de quem recebe.
--   * Aluno: vagas novas do mural que combinam com o portfólio dele (a mesma conta de "Vagas para você":
--     serviço, área do curso, habilidades citadas, tipo de vaga e cidade). Nunca vaga em que ele já
--     demonstrou interesse, nem a mesma vaga duas vezes.
--   * Contratante aprovado: talentos novos ou atualizados que combinam com as vagas abertas dele.
--     O e-mail não traz nome, foto nem contato do aluno: só o curso, a vaga e o link do portfólio
--     (que segue as regras de login do site).
--
-- LGPD: começa DESLIGADO para todo mundo. A pessoa liga em /alertas (ou no painel) e escolhe
-- "todo dia" ou "toda semana" e o quanto precisa combinar. Todo e-mail tem o link "parar de receber"
-- (/alertas/sair), que desliga sem precisar de login. Excluir a conta apaga tudo daqui junto.
--
-- NADA É ENVIADO só por rodar este arquivo. O envio depende de três coisas que a equipe liga depois:
--   1. os segredos do serviço de e-mail no Vault (alertas_provedor, alertas_api_key, alertas_remetente);
--   2. o segredo alertas_ligado = 'sim';
--   3. o agendamento (arquivo supabase/alertas/ligar-alertas-vagas.sql).
-- Sem isso, public.enviar_alertas_vagas() só conta quantos e-mails sairiam (modo simulação).
--
-- Pode rodar mais de uma vez sem problema. Rode no SQL Editor do Supabase, sem texto selecionado.

create extension if not exists pg_net with schema extensions;

-- 1. Preferências de cada conta ----------------------------------------------------------------

create table if not exists public.alertas_preferencias (
  id uuid primary key references auth.users (id) on delete cascade,
  frequencia text not null default 'desligado' check (frequencia in ('desligado', 'diario', 'semanal')),
  -- combina = nota 30 ou mais; combina_muito = 60 ou mais (as mesmas faixas do selo no site).
  exigencia text not null default 'combina' check (exigencia in ('combina', 'combina_muito')),
  -- Vai no link "parar de receber" de cada e-mail. Não sai do banco por nenhum outro caminho.
  token uuid not null unique default gen_random_uuid(),
  ligado_em timestamptz,
  desligado_em timestamptz,
  ultimo_envio_em timestamptz,
  atualizado_em timestamptz not null default now()
);

-- Ninguém lê nem grava direto: só pelas funções abaixo.
alter table public.alertas_preferencias enable row level security;
revoke all on public.alertas_preferencias from anon, authenticated;

-- Cada e-mail enviado, só para contar o teto de 3 por semana no modo diário (01/12/2026).
create table if not exists public.alertas_envios (
  usuario_id uuid not null references auth.users (id) on delete cascade,
  enviado_em timestamptz not null default now()
);
create index if not exists alertas_envios_usuario on public.alertas_envios (usuario_id, enviado_em desc);
alter table public.alertas_envios enable row level security;
revoke all on public.alertas_envios from anon, authenticated;

-- O que já foi avisado, para não mandar a mesma vaga (ou o mesmo talento) duas vezes.
create table if not exists public.alertas_enviados (
  usuario_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('vaga', 'talento')),
  item_id uuid not null,
  enviado_em timestamptz not null default now(),
  primary key (usuario_id, tipo, item_id)
);
alter table public.alertas_enviados enable row level security;
revoke all on public.alertas_enviados from anon, authenticated;

-- 2. Funções do site ---------------------------------------------------------------------------

-- O serviço de e-mail está ligado? (só sim/não; nenhum segredo sai daqui)
create or replace function public.alertas_servico_ligado()
returns boolean
language sql stable security definer set search_path = public, vault
as $$
  select coalesce((select decrypted_secret = 'sim' from vault.decrypted_secrets where name = 'alertas_ligado' limit 1), false);
$$;
revoke all on function public.alertas_servico_ligado() from public, anon, authenticated;

create or replace function public.minhas_preferencias_alertas()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'frequencia', coalesce(a.frequencia, 'desligado'),
    'exigencia', a.exigencia,
    'ligado_em', a.ligado_em,
    'ultimo_envio_em', a.ultimo_envio_em,
    'servico_ligado', public.alertas_servico_ligado()
  )
  from (select 1) x
  left join public.alertas_preferencias a on a.id = auth.uid()
  where auth.uid() is not null;
$$;
revoke all on function public.minhas_preferencias_alertas() from public, anon;
grant execute on function public.minhas_preferencias_alertas() to authenticated;

create or replace function public.salvar_preferencias_alertas(p_frequencia text, p_exigencia text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para escolher os alertas';
  end if;
  if p_frequencia not in ('desligado', 'diario', 'semanal') or p_exigencia not in ('combina', 'combina_muito') then
    raise exception 'Opção de alerta inválida';
  end if;
  if not exists (select 1 from public.contas c where c.id = auth.uid() and c.tipo in ('colaborador', 'contratante')) then
    raise exception 'Termine o cadastro da conta antes de ligar os alertas';
  end if;

  insert into public.alertas_preferencias as a (id, frequencia, exigencia, ligado_em, desligado_em)
  values (
    auth.uid(), p_frequencia, p_exigencia,
    case when p_frequencia <> 'desligado' then now() end,
    case when p_frequencia = 'desligado' then now() end
  )
  on conflict (id) do update set
    frequencia = excluded.frequencia,
    exigencia = excluded.exigencia,
    -- Guarda quando a pessoa ligou (consentimento) e quando desligou.
    ligado_em = case when a.frequencia = 'desligado' and excluded.frequencia <> 'desligado' then now() else a.ligado_em end,
    desligado_em = case when a.frequencia <> 'desligado' and excluded.frequencia = 'desligado' then now() else a.desligado_em end,
    atualizado_em = now();

  return public.minhas_preferencias_alertas();
end;
$$;
revoke all on function public.salvar_preferencias_alertas(text, text) from public, anon;
grant execute on function public.salvar_preferencias_alertas(text, text) to authenticated;

-- Link "parar de receber" do e-mail: funciona sem login, só com o código do próprio e-mail.
create or replace function public.descadastrar_alertas(p_token uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  update public.alertas_preferencias
     set desligado_em = case when frequencia <> 'desligado' then now() else desligado_em end,
         frequencia = 'desligado',
         atualizado_em = now()
   where token = p_token;
  return found;
end;
$$;
revoke all on function public.descadastrar_alertas(uuid) from public;
grant execute on function public.descadastrar_alertas(uuid) to anon, authenticated;

-- 3. A mesma conta de compatibilidade do site (lib/compatibilidade.ts) ---------------------------

-- Serviço → área e curso → áreas. NÃO edite à mão: rode scripts/gerar-sql-compatibilidade.mjs.
-- <gerado por scripts/gerar-sql-compatibilidade.mjs>
create or replace function public.alertas_area_do_servico(p_servico text)
returns text language sql immutable set search_path = public as $$
  select case p_servico
    when 'Identidade visual' then 'Design e artes'
    when 'Design gráfico' then 'Design e artes'
    when 'Design editorial' then 'Design e artes'
    when 'Ilustração' then 'Design e artes'
    when 'UX/UI design' then 'Design e artes'
    when 'Design de embalagem' then 'Design e artes'
    when 'Modelagem 3D' then 'Design e artes'
    when 'Moda e figurino' then 'Design e artes'
    when 'Fotografia' then 'Foto, vídeo e áudio'
    when 'Vídeo e edição' then 'Foto, vídeo e áudio'
    when 'Motion design e animação' then 'Foto, vídeo e áudio'
    when 'Locução e podcast' then 'Foto, vídeo e áudio'
    when 'Produção musical' then 'Foto, vídeo e áudio'
    when 'Social media' then 'Comunicação e marketing'
    when 'Marketing digital e tráfego pago' then 'Comunicação e marketing'
    when 'Redação e revisão' then 'Comunicação e marketing'
    when 'Assessoria de imprensa' then 'Comunicação e marketing'
    when 'Roteiro' then 'Comunicação e marketing'
    when 'Tradução' then 'Comunicação e marketing'
    when 'Organização de eventos' then 'Comunicação e marketing'
    when 'Sites e sistemas' then 'Tecnologia'
    when 'Landing page' then 'Tecnologia'
    when 'Loja virtual' then 'Tecnologia'
    when 'Manutenção de sites' then 'Tecnologia'
    when 'Aplicativos' then 'Tecnologia'
    when 'Banco de dados e APIs' then 'Tecnologia'
    when 'Chatbot e atendimento automático' then 'Tecnologia'
    when 'Automação e planilhas' then 'Tecnologia'
    when 'Análise de dados' then 'Tecnologia'
    when 'Dashboards e BI' then 'Tecnologia'
    when 'SEO e desempenho de sites' then 'Tecnologia'
    when 'Testes e qualidade de software' then 'Tecnologia'
    when 'Segurança e LGPD básica' then 'Tecnologia'
    when 'Domínio, e-mail e hospedagem' then 'Tecnologia'
    when 'Suporte e manutenção de computadores' then 'Tecnologia'
    when 'Jogos digitais' then 'Tecnologia'
    when 'Projeto de interiores' then 'Arquitetura e engenharia'
    when 'Projeto arquitetônico' then 'Arquitetura e engenharia'
    when 'Maquete e renderização' then 'Arquitetura e engenharia'
    when 'Desenho técnico (CAD)' then 'Arquitetura e engenharia'
    when 'Plano de negócios' then 'Negócios'
    when 'Pesquisa de mercado' then 'Negócios'
    when 'Consultoria financeira e contábil' then 'Negócios'
    when 'Gestão de redes e atendimento' then 'Negócios'
    when 'Aulas particulares e reforço' then 'Educação'
    when 'Aulas de idiomas' then 'Educação'
    when 'Aulas de música' then 'Educação'
  end;
$$;

create or replace function public.alertas_areas_do_curso(p_curso text)
returns text[] language sql immutable set search_path = public as $$
  select coalesce(case p_curso
    when 'Administração' then array['Negócios', 'Comunicação e marketing']
    when 'Análise e Desenvolvimento de Sistemas' then array['Tecnologia']
    when 'Arquitetura e Urbanismo' then array['Arquitetura e engenharia', 'Design e artes']
    when 'Artes Visuais' then array['Design e artes', 'Foto, vídeo e áudio', 'Educação']
    when 'Ciência da Computação' then array['Tecnologia']
    when 'Ciências Contábeis' then array['Negócios']
    when 'Ciências Econômicas' then array['Negócios']
    when 'Cinema e Audiovisual' then array['Foto, vídeo e áudio', 'Comunicação e marketing']
    when 'Design' then array['Design e artes', 'Foto, vídeo e áudio']
    when 'Design de Interiores' then array['Arquitetura e engenharia', 'Design e artes']
    when 'Design de Moda' then array['Design e artes']
    when 'Design Gráfico' then array['Design e artes', 'Foto, vídeo e áudio']
    when 'Engenharia Civil' then array['Arquitetura e engenharia']
    when 'Engenharia de Computação' then array['Tecnologia']
    when 'Engenharia de Produção' then array['Arquitetura e engenharia', 'Negócios']
    when 'Engenharia de Software' then array['Tecnologia']
    when 'Engenharia Elétrica' then array['Arquitetura e engenharia', 'Tecnologia']
    when 'Engenharia Mecânica' then array['Arquitetura e engenharia']
    when 'Engenharia Química' then array['Arquitetura e engenharia']
    when 'Fotografia' then array['Foto, vídeo e áudio', 'Design e artes']
    when 'Gestão Comercial' then array['Negócios', 'Comunicação e marketing']
    when 'Gestão de Recursos Humanos' then array['Negócios']
    when 'Gestão Financeira' then array['Negócios']
    when 'Jogos Digitais' then array['Tecnologia', 'Design e artes']
    when 'Jornalismo' then array['Comunicação e marketing', 'Foto, vídeo e áudio']
    when 'Letras' then array['Comunicação e marketing', 'Educação']
    when 'Marketing' then array['Comunicação e marketing', 'Negócios']
    when 'Matemática' then array['Educação', 'Tecnologia']
    when 'Música' then array['Foto, vídeo e áudio', 'Educação']
    when 'Pedagogia' then array['Educação']
    when 'Publicidade e Propaganda' then array['Comunicação e marketing', 'Design e artes', 'Foto, vídeo e áudio']
    when 'Radialismo' then array['Foto, vídeo e áudio', 'Comunicação e marketing']
    when 'Relações Internacionais' then array['Comunicação e marketing', 'Negócios']
    when 'Relações Públicas' then array['Comunicação e marketing']
    when 'Sistemas de Informação' then array['Tecnologia']
  end, '{}'::text[]);
$$;
-- </gerado>

-- Minúsculas e sem acento, como o normalizar() do site.
create or replace function public.alertas_normalizar(t text)
returns text language sql immutable set search_path = public as $$
  select lower(translate(coalesce(t, ''),
    'áàâãäåéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaaeeeeiiiiooooouuuucnaaaaaaeeeeiiiiooooouuuucn'));
$$;

-- Nota de 0 a 100 e o porquê, no mesmo formato do site:
--   +40 serviço que a pessoa oferece; +20 área do curso; +10 por habilidade citada (até 3);
--   +10 tipo de vaga que procura; +5 mesma cidade.
create or replace function public.alertas_compatibilidade(
  p_curso text, p_servicos text[], p_habilidades text[], p_tipos text[], p_cidade text,
  v_servico text, v_tipo text, v_cidade text, v_titulo text, v_descricao text
)
returns jsonb
language plpgsql immutable set search_path = public
as $$
declare
  v_pontos int := 0;
  v_texto text := public.alertas_normalizar(coalesce(v_titulo, '') || ' ' || coalesce(v_descricao, ''));
  v_citadas text[] := '{}';
  v_vistas text[] := '{}';
  v_hab text;
  v_norm text;
  v_area boolean := false;
  v_oferece boolean := coalesce(v_servico = any (p_servicos), false);
  v_tipo_ok boolean := coalesce(v_tipo = any (p_tipos), false);
  v_minha text := btrim(public.alertas_normalizar((regexp_split_to_array(coalesce(p_cidade, ''), '[,/-]'))[1]));
  v_dela text := btrim(public.alertas_normalizar((regexp_split_to_array(coalesce(v_cidade, ''), '[,/-]'))[1]));
  v_mesma_cidade boolean;
begin
  if v_oferece then v_pontos := v_pontos + 40; end if;

  v_area := public.alertas_area_do_servico(v_servico) is not null
            and public.alertas_area_do_servico(v_servico) = any (public.alertas_areas_do_curso(p_curso));
  if v_area then v_pontos := v_pontos + 20; end if;

  foreach v_hab in array coalesce(p_habilidades, '{}') loop
    v_hab := btrim(v_hab);
    continue when v_hab = '' or v_hab = any (v_vistas);
    v_vistas := v_vistas || v_hab;
    exit when cardinality(v_citadas) >= 3;
    v_norm := btrim(public.alertas_normalizar(v_hab));
    continue when length(v_norm) < 2;
    if v_texto ~ ('(^|[^a-z0-9])' || regexp_replace(v_norm, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '($|[^a-z0-9])') then
      v_citadas := v_citadas || v_hab;
    end if;
  end loop;
  v_pontos := v_pontos + 10 * cardinality(v_citadas);

  if v_tipo_ok then v_pontos := v_pontos + 10; end if;

  v_mesma_cidade := v_minha <> '' and v_minha = v_dela;
  if v_mesma_cidade then v_pontos := v_pontos + 5; end if;

  return jsonb_build_object(
    'pontos', least(100, v_pontos),
    'servico', v_oferece,
    'area', v_area,
    'habilidades', to_jsonb(v_citadas),
    'tipo', v_tipo_ok,
    'cidade', case when v_mesma_cidade then btrim(split_part(v_cidade, ',', 1)) end
  );
end;
$$;

-- 4. Montagem dos e-mails ----------------------------------------------------------------------

-- Texto de usuário dentro do HTML do e-mail sempre passa por aqui.
create or replace function public.alertas_html(t text)
returns text language sql immutable set search_path = public as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;');
$$;

create or replace function public.alertas_rotulo(p_pontos int)
returns text language sql immutable set search_path = public as $$
  select case when p_pontos >= 60 then 'Combina muito' when p_pontos >= 30 then 'Combina' else 'Pode combinar' end;
$$;

-- "Por que combina", escrito para quem recebe: o aluno (você) ou o contratante (o talento).
create or replace function public.alertas_motivos(c jsonb, p_para text, p_servico text, p_curso text, p_tipo text)
returns text[] language plpgsql immutable set search_path = public as $$
declare
  m text[] := '{}';
  h text[] := array(select jsonb_array_elements_text(c -> 'habilidades'));
begin
  if (c ->> 'servico')::boolean then
    m := m || case when p_para = 'aluno' then 'Você oferece ' || p_servico else 'Oferece ' || p_servico end;
  end if;
  if (c ->> 'area')::boolean then
    m := m || case when p_para = 'aluno' then 'É da área do seu curso (' || p_curso || ')' else 'Cursa ' || p_curso || ', da área da vaga' end;
  end if;
  if cardinality(h) > 0 then
    m := m || case
      when p_para = 'aluno' then (case when cardinality(h) = 1 then 'Cita sua habilidade: ' else 'Cita suas habilidades: ' end) || array_to_string(h, ', ')
      else 'Tem o que a vaga cita: ' || array_to_string(h, ', ') end;
  end if;
  if (c ->> 'tipo')::boolean then
    m := m || case when p_para = 'aluno' then 'Você procura ' || lower(p_tipo) else 'Procura ' || lower(p_tipo) end;
  end if;
  if c ->> 'cidade' is not null then
    m := m || case when p_para = 'aluno' then 'Na sua cidade (' || (c ->> 'cidade') || ')' else 'Na cidade da vaga (' || (c ->> 'cidade') || ')' end;
  end if;
  return m;
end;
$$;

create or replace function public.alertas_site()
returns text language sql stable security definer set search_path = public, vault as $$
  select rtrim(coalesce(
    (select nullif(btrim(decrypted_secret), '') from vault.decrypted_secrets where name = 'alertas_site_url' limit 1),
    'https://folium-phi.vercel.app'), '/');
$$;
revoke all on function public.alertas_site() from public, anon, authenticated;

-- Moldura do e-mail, no visual dos e-mails de login (supabase/emails).
-- Modo escuro (01/12/2026): o e-mail declara que aceita claro e escuro e traz cores próprias de bom contraste
-- para o escuro. Sem isso, apps como o Samsung E-mail invertem as cores sozinhos e o texto some.
create or replace function public.alertas_moldura(p_titulo text, p_intro text, p_cartoes text, p_botao text, p_link text, p_rodape text)
returns text language sql immutable set search_path = public as $$
  select '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>' || p_titulo || '</title>'
    || '<style>:root{color-scheme:light dark;supported-color-schemes:light dark}'
    || '@media (prefers-color-scheme:dark){.bg{background-color:#1c2318!important}.card{background-color:#263020!important;border-color:#4a5a40!important;border-top-color:#c4723d!important}.t{color:#f3ecd9!important}.m{color:#d6cfb9!important}.ac{color:#f0b27f!important}.lk,.rod a{color:#f0b27f!important}.brd{border-color:#4a5a40!important}}'
    || '[data-ogsc] .t{color:#f3ecd9!important}[data-ogsc] .m{color:#d6cfb9!important}[data-ogsc] .ac,[data-ogsc] .lk,[data-ogsc] .rod a{color:#f0b27f!important}[data-ogsb] .bg{background-color:#1c2318!important}[data-ogsb] .card{background-color:#263020!important}'
    || '</style></head>'
    || '<body class="bg" style="margin:0;padding:0;background-color:#f6f0e4;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f0e4" class="bg" style="background-color:#f6f0e4;"><tr><td align="center" style="padding:32px 16px;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">'
    || '<tr><td class="t" style="padding:0 4px 16px 4px;font-family:''Arial Black'',Arial,sans-serif;font-size:22px;letter-spacing:1px;color:#2f3e2a;">F&Oacute;LIUM</td></tr>'
    || '<tr><td class="card" bgcolor="#fffcf6" style="background-color:#fffcf6;border:1px solid #e3d8c4;border-top:5px solid #2f3e2a;border-radius:4px 14px 14px 14px;padding:28px 24px;">'
    || '<p class="ac" style="margin:0 0 8px 0;font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;color:#94532c;">Alerta do F&oacute;lium</p>'
    || '<h1 class="t" style="margin:0 0 12px 0;font-family:''Arial Black'',Arial,sans-serif;font-size:24px;line-height:1.15;color:#2f3e2a;">' || p_titulo || '</h1>'
    || '<p class="t" style="margin:0 0 20px 0;font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#2f3e2a;">' || p_intro || '</p>'
    || p_cartoes
    || '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;"><tr><td align="center" bgcolor="#a05a31" style="background-color:#a05a31;border-radius:999px;">'
    || '<a href="' || p_link || '" style="display:inline-block;padding:13px 26px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">' || p_botao || '</a></td></tr></table>'
    || '</td></tr>'
    || '<tr><td class="m rod" style="padding:18px 8px 0 8px;font-family:Arial,sans-serif;font-size:12px;line-height:1.55;color:#5f6b58;">' || p_rodape || '</td></tr>'
    || '</table></td></tr></table></body></html>';
$$;

create or replace function public.alertas_cartao(p_topo text, p_titulo text, p_sub text, p_motivos text[], p_link text, p_link_texto text)
returns text language sql immutable set search_path = public as $$
  select '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="brd" style="margin:0 0 14px 0;border:1px solid #e3d8c4;border-radius:10px;"><tr><td class="t" style="padding:14px 16px;font-family:Arial,sans-serif;color:#2f3e2a;">'
    || '<p class="ac" style="margin:0 0 4px 0;font-size:12px;font-weight:bold;color:#94532c;">' || public.alertas_html(p_topo) || '</p>'
    || '<p class="t" style="margin:0 0 2px 0;font-size:16px;font-weight:bold;color:#2f3e2a;">' || public.alertas_html(p_titulo) || '</p>'
    || '<p class="m" style="margin:0 0 8px 0;font-size:13px;color:#5f6b58;">' || public.alertas_html(p_sub) || '</p>'
    || coalesce('<ul class="t" style="margin:0 0 8px 0;padding-left:18px;font-size:13px;line-height:1.5;color:#2f3e2a;">'
       || (select string_agg('<li class="t" style="color:#2f3e2a;">' || public.alertas_html(x) || '</li>', '') from unnest(p_motivos) x) || '</ul>', '')
    || '<a class="lk" href="' || p_link || '" style="font-size:13px;font-weight:bold;color:#a05a31;">' || p_link_texto || '</a>'
    || '</td></tr></table>';
$$;

-- Quem recebe o quê agora. Só a equipe (SQL Editor) e o agendamento usam; o site não chega aqui.
-- Para ver uma prévia sem mandar nada:  select email, assunto, texto from public.alertas_montar('diario');
create or replace function public.alertas_montar(p_frequencia text)
returns table (usuario_id uuid, tipo text, email text, assunto text, html text, texto text, itens uuid[], link_sair text)
language plpgsql stable security definer set search_path = public
as $$
declare
  r record;
  v_site text := public.alertas_site();
  v_intervalo interval := case p_frequencia when 'diario' then interval '20 hours' else interval '6 days 20 hours' end;
  v_lista jsonb;
  v_total int;
  v_cartoes text;
  v_linhas text;
  v_extra text;
  v_rodape text;
  i jsonb;
begin
  if p_frequencia not in ('diario', 'semanal') then
    raise exception 'Frequência inválida: use diario ou semanal';
  end if;

  -- 4a. Alunos: vagas novas que combinam com o portfólio.
  for r in
    select a.id, a.token, a.exigencia, u.email::text as email,
           p.nome, p.curso, p.servicos, p.habilidades, p.tipos_vaga, p.cidade
      from public.alertas_preferencias a
      join public.contas c on c.id = a.id and c.tipo = 'colaborador'
      join public.perfis p on p.id = a.id
      join auth.users u on u.id = a.id and u.email is not null and u.email_confirmed_at is not null
     where a.frequencia = p_frequencia
       and (a.ultimo_envio_em is null or a.ultimo_envio_em < now() - v_intervalo)
       -- Pausa automática: quem não entra há 60 dias não recebe (a escolha fica guardada para quando voltar).
       and coalesce(u.last_sign_in_at, u.created_at) > now() - interval '60 days'
       -- Teto: no máximo 3 e-mails em 7 dias, mesmo no modo diário.
       and (select count(*) from public.alertas_envios ev where ev.usuario_id = a.id and ev.enviado_em > now() - interval '7 days') < 3
       and not public.conta_suspensa(a.id)
  loop
    select jsonb_agg(x order by x.ordem), max(x.total)
      into v_lista, v_total
      from (
        select row_number() over (order by (cp ->> 'pontos')::int desc, o.destaque desc, coalesce(o.aprovada_em, o.criada_em) desc) as ordem,
               count(*) over () as total,
               o.id, o.titulo, o.empresa, o.cidade, o.tipo, (cp ->> 'pontos')::int as pontos,
               public.alertas_motivos(cp, 'aluno', o.servico, r.curso, o.tipo) as motivos
          from public.oportunidades o
          cross join lateral public.alertas_compatibilidade(
            r.curso, r.servicos, r.habilidades, r.tipos_vaga, r.cidade,
            o.servico, o.tipo, o.cidade, o.titulo, o.descricao) cp
         where o.status = 'aprovada'
           and coalesce(o.aprovada_em, o.criada_em) > now() - interval '30 days'
           and o.autor_id is distinct from r.id
           and (o.autor_id is null or not public.conta_suspensa(o.autor_id))
           and not exists (select 1 from public.interesses it where it.oportunidade_id = o.id and it.perfil_id = r.id)
           and not exists (select 1 from public.alertas_enviados e where e.usuario_id = r.id and e.tipo = 'vaga' and e.item_id = o.id)
           and (cp ->> 'pontos')::int >= case r.exigencia when 'combina_muito' then 60 else 30 end
         order by 1
         limit 5
      ) x;

    continue when v_lista is null;

    v_cartoes := '';
    v_linhas := '';
    for i in select * from jsonb_array_elements(v_lista) loop
      v_cartoes := v_cartoes || public.alertas_cartao(
        (i ->> 'tipo') || ' · ' || public.alertas_rotulo((i ->> 'pontos')::int) || ' ' || (i ->> 'pontos') || '%',
        i ->> 'titulo', (i ->> 'empresa') || ' · ' || (i ->> 'cidade'),
        array(select jsonb_array_elements_text(i -> 'motivos')),
        v_site || '/oportunidades/', 'Ver no mural');
      v_linhas := v_linhas || '- ' || (i ->> 'titulo') || ' (' || (i ->> 'empresa') || ', ' || (i ->> 'tipo') || ') · '
        || public.alertas_rotulo((i ->> 'pontos')::int) || ' ' || (i ->> 'pontos') || '%' || E'\n';
    end loop;
    v_extra := case when v_total > 5 then format('<p style="margin:0 0 14px 0;font-family:Arial,sans-serif;font-size:13px;color:#5f6b58;">E mais %s no mural.</p>', v_total - 5) else '' end;
    v_rodape := 'Voc&ecirc; recebe este e-mail porque ligou os alertas de vagas no F&oacute;lium. '
      || '<a href="' || v_site || '/alertas/" style="color:#5f6b58;">Mudar frequ&ecirc;ncia</a> &middot; '
      || '<a href="' || v_site || '/alertas/sair/?t=' || r.token || '" style="color:#5f6b58;">Parar de receber</a>';

    usuario_id := r.id;
    tipo := 'vaga';
    email := r.email;
    assunto := case when jsonb_array_length(v_lista) = 1 then '1 vaga nova combina com você' else jsonb_array_length(v_lista) || ' vagas novas combinam com você' end;
    html := public.alertas_moldura(
      assunto,
      'Oi' || coalesce(', ' || public.alertas_html(nullif(split_part(btrim(r.nome), ' ', 1), '')), '') || '! Estas vagas chegaram no mural e combinam com o seu portf&oacute;lio. A nota usa os servi&ccedil;os, o curso, as habilidades e o tipo de vaga que voc&ecirc; marcou.',
      v_cartoes || v_extra, 'Abrir o mural de vagas', v_site || '/oportunidades/', v_rodape);
    texto := assunto || E'\n\n' || v_linhas || E'\nMural: ' || v_site || '/oportunidades/'
      || E'\n\nMudar frequência: ' || v_site || '/alertas/' || E'\nParar de receber: ' || v_site || '/alertas/sair/?t=' || r.token;
    itens := array(select (jsonb_array_elements(v_lista) ->> 'id')::uuid);
    link_sair := v_site || '/alertas/sair/?t=' || r.token;
    return next;
  end loop;

  -- 4b. Contratantes aprovados: talentos novos ou atualizados que combinam com as vagas abertas.
  for r in
    select a.id, a.token, a.exigencia, u.email::text as email, c.nome, c.empresa
      from public.alertas_preferencias a
      join public.contas c on c.id = a.id and c.tipo = 'contratante' and c.aprovada_em is not null
      join auth.users u on u.id = a.id and u.email is not null and u.email_confirmed_at is not null
     where a.frequencia = p_frequencia
       and (a.ultimo_envio_em is null or a.ultimo_envio_em < now() - v_intervalo)
       -- Pausa automática: quem não entra há 60 dias não recebe (a escolha fica guardada para quando voltar).
       and coalesce(u.last_sign_in_at, u.created_at) > now() - interval '60 days'
       -- Teto: no máximo 3 e-mails em 7 dias, mesmo no modo diário.
       and (select count(*) from public.alertas_envios ev where ev.usuario_id = a.id and ev.enviado_em > now() - interval '7 days') < 3
       and not public.conta_suspensa(a.id)
  loop
    select jsonb_agg(x order by x.ordem), max(x.total)
      into v_lista, v_total
      from (
        select row_number() over (order by m.pontos desc, m.atualizado_em desc) as ordem, count(*) over () as total, m.*
          from (
            select distinct on (p.id)
                   p.id, p.slug, p.curso, p.semestre, p.atualizado_em,
                   o.titulo as vaga, (cp ->> 'pontos')::int as pontos,
                   public.alertas_motivos(cp, 'contratante', o.servico, p.curso, o.tipo) as motivos
              from public.oportunidades o
              join public.perfis p on p.publicado and p.disponivel and p.id <> r.id
              cross join lateral public.alertas_compatibilidade(
                p.curso, p.servicos, p.habilidades, p.tipos_vaga, p.cidade,
                o.servico, o.tipo, o.cidade, o.titulo, o.descricao) cp
             where o.autor_id = r.id
               and o.status = 'aprovada'
               and coalesce(o.aprovada_em, o.criada_em) > now() - interval '90 days'
               and p.atualizado_em > now() - interval '30 days'
               and not public.conta_suspensa(p.id)
               and not exists (select 1 from public.alertas_enviados e where e.usuario_id = r.id and e.tipo = 'talento' and e.item_id = p.id)
               and (cp ->> 'pontos')::int >= case r.exigencia when 'combina_muito' then 60 else 30 end
             order by p.id, (cp ->> 'pontos')::int desc
          ) m
         order by 1
         limit 5
      ) x;

    continue when v_lista is null;

    v_cartoes := '';
    v_linhas := '';
    for i in select * from jsonb_array_elements(v_lista) loop
      v_cartoes := v_cartoes || public.alertas_cartao(
        'Para a vaga: ' || (i ->> 'vaga'),
        'Aluno(a) de ' || (i ->> 'curso'), (i ->> 'semestre') || 'º semestre · ' || public.alertas_rotulo((i ->> 'pontos')::int) || ' ' || (i ->> 'pontos') || '%',
        array(select jsonb_array_elements_text(i -> 'motivos')),
        v_site || '/perfil/?u=' || (i ->> 'slug'), 'Ver portf&oacute;lio');
      v_linhas := v_linhas || '- Aluno(a) de ' || (i ->> 'curso') || ', para "' || (i ->> 'vaga') || '" · '
        || public.alertas_rotulo((i ->> 'pontos')::int) || ' ' || (i ->> 'pontos') || '%: ' || v_site || '/perfil/?u=' || (i ->> 'slug') || E'\n';
    end loop;
    v_extra := case when v_total > 5 then format('<p style="margin:0 0 14px 0;font-family:Arial,sans-serif;font-size:13px;color:#5f6b58;">E mais %s em Talentos.</p>', v_total - 5) else '' end;
    v_rodape := 'Voc&ecirc; recebe este e-mail porque ligou os alertas de talentos no F&oacute;lium. '
      || '<a href="' || v_site || '/alertas/" style="color:#5f6b58;">Mudar frequ&ecirc;ncia</a> &middot; '
      || '<a href="' || v_site || '/alertas/sair/?t=' || r.token || '" style="color:#5f6b58;">Parar de receber</a>';

    usuario_id := r.id;
    tipo := 'talento';
    email := r.email;
    assunto := case when jsonb_array_length(v_lista) = 1 then '1 talento combina com suas vagas' else jsonb_array_length(v_lista) || ' talentos combinam com suas vagas' end;
    html := public.alertas_moldura(
      assunto,
      'Ol&aacute;' || coalesce(', ' || public.alertas_html(nullif(btrim(coalesce(nullif(r.empresa, ''), r.nome)), '')), '') || '! Estes alunos publicaram ou atualizaram o portf&oacute;lio e combinam com as vagas que voc&ecirc; tem no mural.',
      v_cartoes || v_extra, 'Encontrar talentos', v_site || '/talentos/', v_rodape);
    texto := assunto || E'\n\n' || v_linhas || E'\nTalentos: ' || v_site || '/talentos/'
      || E'\n\nMudar frequência: ' || v_site || '/alertas/' || E'\nParar de receber: ' || v_site || '/alertas/sair/?t=' || r.token;
    itens := array(select (jsonb_array_elements(v_lista) ->> 'id')::uuid);
    link_sair := v_site || '/alertas/sair/?t=' || r.token;
    return next;
  end loop;
end;
$$;
revoke all on function public.alertas_montar(text) from public, anon, authenticated;

-- 5. Envio -------------------------------------------------------------------------------------
-- Chamado pelo agendamento (supabase/alertas/ligar-alertas-vagas.sql). Também dá para chamar à mão:
--   select public.enviar_alertas_vagas('diario');
-- Sem alertas_ligado = 'sim' e sem os segredos do serviço de e-mail, só devolve quantos sairiam.

create or replace function public.enviar_alertas_vagas(p_frequencia text)
returns jsonb
language plpgsql security definer set search_path = public, extensions, vault
as $$
declare
  v_ligado text;
  v_provedor text;
  v_chave text;
  v_remetente text;
  v_falta text[] := '{}';
  v_limite constant int := 250; -- abaixo dos 300/dia do Brevo grátis
  m record;
  n int := 0;
begin
  select decrypted_secret into v_ligado from vault.decrypted_secrets where name = 'alertas_ligado' limit 1;
  select lower(btrim(decrypted_secret)) into v_provedor from vault.decrypted_secrets where name = 'alertas_provedor' limit 1;
  select btrim(decrypted_secret) into v_chave from vault.decrypted_secrets where name = 'alertas_api_key' limit 1;
  select btrim(decrypted_secret) into v_remetente from vault.decrypted_secrets where name = 'alertas_remetente' limit 1;

  if coalesce(v_provedor, '') not in ('resend', 'brevo') then v_falta := v_falta || 'alertas_provedor (resend ou brevo)'::text; end if;
  if coalesce(v_chave, '') = '' then v_falta := v_falta || 'alertas_api_key'::text; end if;
  if coalesce(v_remetente, '') !~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$' then v_falta := v_falta || 'alertas_remetente (um e-mail)'::text; end if;
  if coalesce(v_ligado, '') <> 'sim' then v_falta := v_falta || 'alertas_ligado = sim'::text; end if;

  if cardinality(v_falta) > 0 then
    select count(*) into n from public.alertas_montar(p_frequencia);
    return jsonb_build_object('modo', 'simulacao', 'sairiam', n, 'falta', to_jsonb(v_falta));
  end if;

  delete from public.alertas_enviados where enviado_em < now() - interval '180 days';
  delete from public.alertas_envios where enviado_em < now() - interval '30 days';

  for m in select * from public.alertas_montar(p_frequencia) limit v_limite loop
    if v_provedor = 'resend' then
      perform net.http_post(
        url := 'https://api.resend.com/emails',
        headers := jsonb_build_object('Authorization', 'Bearer ' || v_chave, 'Content-Type', 'application/json'),
        body := jsonb_build_object(
          'from', 'Fólium <' || v_remetente || '>',
          'to', jsonb_build_array(m.email),
          'subject', m.assunto,
          'html', m.html,
          'text', m.texto,
          'headers', jsonb_build_object('List-Unsubscribe', '<' || m.link_sair || '>')
        )
      );
    else
      perform net.http_post(
        url := 'https://api.brevo.com/v3/smtp/email',
        headers := jsonb_build_object('api-key', v_chave, 'Content-Type', 'application/json', 'accept', 'application/json'),
        body := jsonb_build_object(
          'sender', jsonb_build_object('name', 'Fólium', 'email', v_remetente),
          'to', jsonb_build_array(jsonb_build_object('email', m.email)),
          'subject', m.assunto,
          'htmlContent', m.html,
          'textContent', m.texto,
          'headers', jsonb_build_object('List-Unsubscribe', '<' || m.link_sair || '>')
        )
      );
    end if;

    insert into public.alertas_enviados (usuario_id, tipo, item_id)
    select m.usuario_id, m.tipo, x from unnest(m.itens) x
    on conflict do nothing;
    update public.alertas_preferencias set ultimo_envio_em = now() where id = m.usuario_id;
    insert into public.alertas_envios (usuario_id) values (m.usuario_id);
    n := n + 1;
  end loop;

  return jsonb_build_object('modo', 'envio', 'enviados', n);
end;
$$;
revoke all on function public.enviar_alertas_vagas(text) from public, anon, authenticated;


-- Apaga a vaga de teste dos alertas (se já tiver sido apagada, não faz nada).
delete from public.oportunidades where titulo = 'Vaga de teste dos alertas';
