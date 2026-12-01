-- Fólium: recomendações de professores e colegas no portfólio (01/12/2026).
--
-- Como funciona:
--   1. O aluno cria um convite (só um apelido para ele se lembrar de quem é) e recebe um link secreto.
--   2. Quem recebe o link abre /recomendar/?c=... SEM criar conta, escreve nome, cargo e um texto curto.
--      O Fólium NÃO guarda e-mail nem telefone de quem recomenda, e bloqueia links, e-mails e telefones
--      no texto (anti-golpe e anti-spam).
--   3. O texto só vai para o portfólio depois que o aluno APROVA. Ele pode recusar ou remover quando quiser.
--   4. Quem escreveu pode retirar a recomendação a qualquer momento pelo mesmo link (o texto é apagado).
--   5. Qualquer pessoa logada pode denunciar uma recomendação (tabela denuncias); a equipe analisa e remove.
--
-- Proteção dos dados: a tabela é fechada (só o dono do portfólio lê a própria lista); tudo o mais passa por
-- funções que checam quem está chamando. O código do convite é longo e aleatório (não dá para adivinhar),
-- e quem o tem só enxerga o primeiro nome do aluno e o curso.
--
-- Pode rodar mais de uma vez sem problema.
-- Rode este arquivo no SQL Editor do Supabase (sem texto selecionado).

-- 1. Tabela ------------------------------------------------------------------------------------

create table if not exists public.recomendacoes (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfis (id) on delete cascade,
  codigo text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  destino text not null default '' check (length(destino) <= 60),
  relacao text not null default 'outro' check (relacao in ('professor', 'orientador', 'supervisor', 'colega', 'outro')),
  autor_nome text not null default '' check (length(autor_nome) <= 80),
  autor_cargo text not null default '' check (length(autor_cargo) <= 100),
  texto text not null default '' check (length(texto) <= 800),
  status text not null default 'convite' check (status in ('convite', 'recebida', 'aprovada', 'recusada', 'retirada', 'removida')),
  criada_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 days',
  respondida_em timestamptz
);
create index if not exists recomendacoes_perfil on public.recomendacoes (perfil_id, status);

alter table public.recomendacoes enable row level security;
revoke all on public.recomendacoes from anon, authenticated;
grant select on public.recomendacoes to authenticated;

drop policy if exists "aluno ve as proprias recomendacoes" on public.recomendacoes;
create policy "aluno ve as proprias recomendacoes" on public.recomendacoes
  for select to authenticated using (perfil_id = auth.uid());

-- 2. Aluno: criar convite ----------------------------------------------------------------------

create or replace function public.criar_convite_recomendacao(p_destino text, p_relacao text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.recomendacoes;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta para pedir recomendações' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis where id = v_uid) then
    raise exception 'Salve o seu portfólio antes de pedir recomendações' using errcode = 'P0001';
  end if;
  if (select count(*) from public.recomendacoes where perfil_id = v_uid and status in ('convite', 'recebida')) >= 8 then
    raise exception 'Você já tem 8 pedidos em aberto. Apague algum ou espere as respostas.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.recomendacoes where perfil_id = v_uid and criada_em > now() - interval '1 day') >= 10 then
    raise exception 'Muitos pedidos hoje. Tente de novo amanhã.' using errcode = 'P0001';
  end if;

  insert into public.recomendacoes (perfil_id, destino, relacao)
  values (
    v_uid,
    left(trim(coalesce(p_destino, '')), 60),
    case when p_relacao in ('professor', 'orientador', 'supervisor', 'colega') then p_relacao else 'outro' end
  )
  returning * into v_row;

  return jsonb_build_object('id', v_row.id, 'codigo', v_row.codigo);
end;
$$;
revoke all on function public.criar_convite_recomendacao(text, text) from public, anon;
grant execute on function public.criar_convite_recomendacao(text, text) to authenticated;

-- 3. Aluno: aprovar, recusar, remover, apagar --------------------------------------------------

create or replace function public.responder_recomendacao(p_id uuid, p_acao text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v public.recomendacoes;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta' using errcode = '42501';
  end if;
  select * into v from public.recomendacoes where id = p_id and perfil_id = v_uid for update;
  if not found then
    raise exception 'Recomendação não encontrada' using errcode = 'P0002';
  end if;

  if p_acao = 'aprovar' then
    if v.status <> 'recebida' then
      raise exception 'Só dá para aprovar uma recomendação recebida' using errcode = 'P0001';
    end if;
    if (select count(*) from public.recomendacoes where perfil_id = v_uid and status = 'aprovada') >= 10 then
      raise exception 'O portfólio mostra até 10 recomendações. Remova alguma antes de aprovar outra.' using errcode = 'P0001';
    end if;
    update public.recomendacoes set status = 'aprovada' where id = p_id;
  elsif p_acao = 'recusar' then
    if v.status <> 'recebida' then
      raise exception 'Só dá para recusar uma recomendação recebida' using errcode = 'P0001';
    end if;
    update public.recomendacoes set status = 'recusada', texto = '', autor_cargo = '' where id = p_id;
  elsif p_acao = 'remover' then
    if v.status not in ('aprovada', 'recebida') then
      raise exception 'Não há texto para remover' using errcode = 'P0001';
    end if;
    update public.recomendacoes set status = 'removida', texto = '', autor_cargo = '' where id = p_id;
  elsif p_acao = 'apagar' then
    if v.status in ('recebida', 'aprovada') then
      raise exception 'Remova ou recuse a recomendação antes de apagar' using errcode = 'P0001';
    end if;
    delete from public.recomendacoes where id = p_id;
  else
    raise exception 'Ação inválida' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.responder_recomendacao(uuid, text) from public, anon;
grant execute on function public.responder_recomendacao(uuid, text) to authenticated;

-- 4. Quem recomenda (sem conta, só com o código do link) ---------------------------------------

create or replace function public.ver_convite_recomendacao(p_codigo text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'aluno', split_part(p.nome, ' ', 1),
    'curso', p.curso,
    'relacao', r.relacao,
    'status', r.status,
    'expirado', r.status = 'convite' and r.expira_em < now(),
    'autor_nome', r.autor_nome,
    'autor_cargo', r.autor_cargo,
    'texto', r.texto
  )
  from public.recomendacoes r
  join public.perfis p on p.id = r.perfil_id
  where r.codigo = p_codigo and length(p_codigo) >= 40;
$$;
revoke all on function public.ver_convite_recomendacao(text) from public;
grant execute on function public.ver_convite_recomendacao(text) to anon, authenticated;

create or replace function public.enviar_recomendacao(p_codigo text, p_nome text, p_cargo text, p_texto text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.recomendacoes;
  n text := trim(coalesce(p_nome, ''));
  c text := trim(coalesce(p_cargo, ''));
  t text := trim(coalesce(p_texto, ''));
begin
  select * into v from public.recomendacoes where codigo = p_codigo and length(p_codigo) >= 40 for update;
  if not found then
    raise exception 'Este link não é válido.' using errcode = 'P0002';
  end if;
  if v.status not in ('convite', 'recebida') then
    raise exception 'Este pedido já foi respondido ou encerrado.' using errcode = 'P0001';
  end if;
  if v.status = 'convite' and v.expira_em < now() then
    raise exception 'Este link venceu. Peça um novo para o aluno.' using errcode = 'P0001';
  end if;
  if length(n) < 2 or length(n) > 80 then
    raise exception 'Escreva o seu nome (até 80 letras).' using errcode = '22023';
  end if;
  if length(c) > 100 then
    raise exception 'O cargo ou a ligação com o aluno pode ter até 100 letras.' using errcode = '22023';
  end if;
  if length(t) < 40 or length(t) > 800 then
    raise exception 'O texto precisa ter entre 40 e 800 letras.' using errcode = '22023';
  end if;
  -- Sem contatos nem links: o texto é público no portfólio e não pode servir de golpe ou propaganda.
  if (n || ' ' || c || ' ' || t) ~* '(https?:|www\.|@|\.com|\.br\y|\.net\y|\.org\y|\.io\y)'
     or (n || ' ' || c || ' ' || t) ~ '(\d[ .()-]?){8,}' then
    raise exception 'Tire links, e-mails e telefones do texto. O Fólium não mostra contatos.' using errcode = '22023';
  end if;

  update public.recomendacoes
     set autor_nome = n, autor_cargo = c, texto = t, status = 'recebida', respondida_em = now()
   where id = v.id;
end;
$$;
revoke all on function public.enviar_recomendacao(text, text, text, text) from public;
grant execute on function public.enviar_recomendacao(text, text, text, text) to anon, authenticated;

-- Quem escreveu pode retirar a recomendação: o texto e o cargo são apagados.
create or replace function public.retirar_recomendacao(p_codigo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.recomendacoes;
begin
  select * into v from public.recomendacoes where codigo = p_codigo and length(p_codigo) >= 40 for update;
  if not found then
    raise exception 'Este link não é válido.' using errcode = 'P0002';
  end if;
  if v.status not in ('convite', 'recebida', 'aprovada') then
    raise exception 'Esta recomendação já foi encerrada.' using errcode = 'P0001';
  end if;
  update public.recomendacoes set status = 'retirada', texto = '', autor_cargo = '', respondida_em = now() where id = v.id;
end;
$$;
revoke all on function public.retirar_recomendacao(text) from public;
grant execute on function public.retirar_recomendacao(text) to anon, authenticated;

-- 5. Portfólio: só as aprovadas, nas mesmas condições de visibilidade dos collabs -------------------

create or replace function public.recomendacoes_do_perfil(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'autor_nome', r.autor_nome, 'autor_cargo', r.autor_cargo,
    'relacao', r.relacao, 'texto', r.texto, 'em', r.respondida_em
  ) order by r.respondida_em desc), '[]'::jsonb)
  from public.perfis p
  join public.recomendacoes r on r.perfil_id = p.id and r.status = 'aprovada'
  where p.slug = p_slug and p.publicado
    and (auth.uid() is not null or public.vitrine_aberta() or p.link_publico);
$$;
revoke all on function public.recomendacoes_do_perfil(text) from public;
grant execute on function public.recomendacoes_do_perfil(text) to anon, authenticated;

-- 6. Denúncia e equipe -------------------------------------------------------------------------

alter table public.denuncias drop constraint if exists denuncias_alvo_tipo_check;
alter table public.denuncias add constraint denuncias_alvo_tipo_check
  check (alvo_tipo in ('perfil', 'oportunidade', 'recomendacao'));

-- A equipe vê o texto denunciado (a denúncia guarda só o id) e pode tirar do portfólio.
create or replace function public.equipe_ver_recomendacao(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('autor_nome', r.autor_nome, 'autor_cargo', r.autor_cargo, 'texto', r.texto,
                            'status', r.status, 'aluno_slug', p.slug, 'aluno_nome', p.nome)
  from public.recomendacoes r join public.perfis p on p.id = r.perfil_id
  where r.id = p_id and public.eh_equipe();
$$;
revoke all on function public.equipe_ver_recomendacao(uuid) from public, anon;
grant execute on function public.equipe_ver_recomendacao(uuid) to authenticated;

create or replace function public.equipe_remover_recomendacao(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_equipe() then
    raise exception 'Só a equipe' using errcode = '42501';
  end if;
  update public.recomendacoes set status = 'removida', texto = '', autor_cargo = '' where id = p_id;
end;
$$;
revoke all on function public.equipe_remover_recomendacao(uuid) from public, anon;
grant execute on function public.equipe_remover_recomendacao(uuid) to authenticated;

-- 7. LGPD: a cópia dos dados inclui as recomendações recebidas ----------------------------------
-- (Mesma função de 20261130210000_mensagens.sql, com 'recomendacoes_recebidas' a mais.)
create or replace function public.exportar_meus_dados()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v jsonb;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta para baixar seus dados.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'gerado_em', now(),
    'explicacao', 'Cópia dos dados que o Fólium guarda sobre você (LGPD, art. 18). Fotos, currículo e certificados ficam no seu portfólio e podem ser baixados por lá.',
    'login', (select jsonb_build_object('email', u.email, 'criado_em', u.created_at, 'ultimo_acesso', u.last_sign_in_at)
                from auth.users u where u.id = v_uid),
    'nome_de_usuario', (select n.nome from public.nomes_usuario n where n.id = v_uid),
    'conta', (select to_jsonb(c) from public.contas c where c.id = v_uid),
    'portfolio', (select to_jsonb(p) from public.perfis p where p.id = v_uid),
    'trabalhos', coalesce((select jsonb_agg(to_jsonb(t) order by t.ordem) from public.trabalhos t where t.perfil_id = v_uid), '[]'::jsonb),
    'trabalhos_em_collab', coalesce((select jsonb_agg(to_jsonb(cp)) from public.collab_participacoes cp where cp.coautor_id = v_uid), '[]'::jsonb),
    'interesses_em_vagas', coalesce((select jsonb_agg(to_jsonb(i)) from public.interesses i where i.perfil_id = v_uid), '[]'::jsonb),
    'vagas_publicadas', coalesce((select jsonb_agg(to_jsonb(o)) from public.oportunidades o where o.autor_id = v_uid), '[]'::jsonb),
    'talentos_salvos', coalesce((select jsonb_agg(to_jsonb(s)) from public.salvos s where s.contratante_id = v_uid), '[]'::jsonb),
    'convites', coalesce((select jsonb_agg(to_jsonb(cv)) from public.convites cv where cv.perfil_id = v_uid or cv.contratante_id = v_uid), '[]'::jsonb),
    'combinados', coalesce((select jsonb_agg(to_jsonb(cb)) from public.combinados cb where cb.perfil_id = v_uid or cb.contratante_id = v_uid), '[]'::jsonb),
    'avaliacoes_que_escrevi', coalesce((select jsonb_agg(to_jsonb(a)) from public.avaliacoes a where a.autor_id = v_uid), '[]'::jsonb),
    'avaliacoes_que_recebi', coalesce((select jsonb_agg(to_jsonb(a) - 'autor_id') from public.avaliacoes a
                                        where a.alvo_id = v_uid and not a.oculta
                                          and public.avaliacao_revelada(a.combinado_id, a.criado_em)), '[]'::jsonb),
    'denuncias_e_pedidos_de_ajuda_que_enviei', coalesce((select jsonb_agg(to_jsonb(oc) - 'alvo_id') from public.ocorrencias oc where oc.autor_id = v_uid), '[]'::jsonb),
    'feedbacks', coalesce((select jsonb_agg(to_jsonb(f)) from public.feedbacks f where f.autor_id = v_uid), '[]'::jsonb),
    'pesquisas_de_satisfacao', coalesce((select jsonb_agg(to_jsonb(ps) order by ps.criado_em) from public.pesquisas_satisfacao ps where ps.autor_id = v_uid), '[]'::jsonb),
    'conversas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'conversa_id', c.id, 'criada_em', c.criada_em,
               'mensagens', coalesce((select jsonb_agg(jsonb_build_object(
                                 'de', case when m.autor_id = v_uid then 'você' else 'a outra pessoa' end,
                                 'texto', m.texto, 'em', m.criada_em) order by m.criada_em, m.id)
                               from public.mensagens m where m.conversa_id = c.id), '[]'::jsonb))
             order by c.criada_em)
        from public.conversas c where v_uid in (c.contratante_id, c.aluno_id)), '[]'::jsonb),
    'recomendacoes_recebidas', coalesce((select jsonb_agg(to_jsonb(r) - 'codigo' order by r.criada_em) from public.recomendacoes r where r.perfil_id = v_uid), '[]'::jsonb),
    'pessoas_que_bloqueei', (select count(*) from public.bloqueios b where b.quem_id = v_uid),
    'visitas_ao_portfolio', jsonb_build_object(
      'total', (select count(*) from public.visitas_perfil vp where vp.perfil_id = v_uid),
      'observacao', 'Guardamos só a contagem por dia. Ninguém vê quem visitou.')
  ) into v;

  return v;
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
