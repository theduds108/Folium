-- Fólium: pesquisa de satisfação (30/11/2026).
--
-- Alunos e contratantes respondem em 1 minuto, na página /feedback (aba "Pesquisa rápida"):
-- nota geral, se recomendariam, se foi fácil, o que mais ajudou, o que melhorar e um comentário.
-- No comentário, a pessoa pode AUTORIZAR que ele vire depoimento (com o nome ou sem o nome).
--
-- Quem vê o quê:
-- - A própria pessoa vê só as respostas dela (para o site saber que já respondeu e para retirar a autorização).
-- - A equipe (tabela "equipe") vê todas, publica ou tira depoimentos da página inicial e pode excluir respostas.
-- - Visitantes veem só os depoimentos AUTORIZADOS e PUBLICADOS pela equipe, pela função depoimentos_publicos():
--   texto do comentário + assinatura (nome e curso, nome da empresa, ou "Estudante de <curso>" / "Contratante").
--   Nenhum e-mail, telefone, id ou nota individual sai do banco.
-- - Ao excluir a conta, as respostas da pessoa são apagadas junto (inclusive depoimentos publicados).
--
-- Pode rodar mais de uma vez sem problema.
-- Rode no SQL Editor do Supabase, sem texto selecionado, depois das migrações anteriores.

create table if not exists public.pesquisas_satisfacao (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  -- Preenchido pelo banco a partir da conta (o site não decide isso).
  tipo_conta text not null default 'colaborador' check (tipo_conta in ('colaborador', 'contratante')),
  nota smallint not null check (nota between 1 and 5),
  recomenda smallint not null check (recomenda between 0 and 10),
  facilidade smallint check (facilidade between 1 and 5),
  mais_ajudou text not null default '' check (length(mais_ajudou) <= 80),
  melhorar text not null default '' check (length(melhorar) <= 600),
  comentario text not null default '' check (length(comentario) <= 600),
  autoriza_depoimento boolean not null default false,
  assinatura text not null default 'nome' check (assinatura in ('nome', 'anonimo')),
  -- Só a equipe publica (função equipe_publicar_depoimento). Vazio = não aparece no site.
  publicado_em timestamptz,
  criado_em timestamptz not null default now()
);

create index if not exists pesquisas_satisfacao_autor on public.pesquisas_satisfacao (autor_id, criado_em desc);

alter table public.pesquisas_satisfacao enable row level security;

drop policy if exists "logados respondem pesquisa" on public.pesquisas_satisfacao;
create policy "logados respondem pesquisa" on public.pesquisas_satisfacao
  for insert to authenticated with check (autor_id = auth.uid());

drop policy if exists "cada um le a propria pesquisa" on public.pesquisas_satisfacao;
create policy "cada um le a propria pesquisa" on public.pesquisas_satisfacao
  for select to authenticated using (autor_id = auth.uid() or public.eh_equipe());

drop policy if exists "equipe exclui pesquisa" on public.pesquisas_satisfacao;
create policy "equipe exclui pesquisa" on public.pesquisas_satisfacao
  for delete to authenticated using (public.eh_equipe());

-- Ninguém altera direto: retirar autorização e publicar passam pelas funções abaixo.
revoke all on public.pesquisas_satisfacao from anon;
revoke update on public.pesquisas_satisfacao from authenticated;
grant select, insert, delete on public.pesquisas_satisfacao to authenticated;

-- Ao responder: tipo de conta vem da conta, nada nasce publicado, e no máximo 1 resposta a cada 30 dias.
create or replace function public.preparar_pesquisa_satisfacao()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tipo text;
begin
  select c.tipo into v_tipo from public.contas c where c.id = new.autor_id;
  if v_tipo is null or v_tipo not in ('colaborador', 'contratante') then
    raise exception 'Pesquisa só para alunos e contratantes' using errcode = '42501';
  end if;
  if exists (select 1 from public.pesquisas_satisfacao
             where autor_id = new.autor_id and criado_em > now() - interval '30 days') then
    raise exception 'Pesquisa ja respondida' using errcode = 'P0001';
  end if;
  new.tipo_conta := v_tipo;
  new.publicado_em := null;
  new.criado_em := now();
  new.mais_ajudou := btrim(new.mais_ajudou);
  new.melhorar := btrim(new.melhorar);
  new.comentario := btrim(new.comentario);
  -- Sem comentário não há o que autorizar.
  if new.comentario = '' then
    new.autoriza_depoimento := false;
  end if;
  return new;
end;
$$;
revoke all on function public.preparar_pesquisa_satisfacao() from public, anon, authenticated;

drop trigger if exists preparar_pesquisa_satisfacao on public.pesquisas_satisfacao;
create trigger preparar_pesquisa_satisfacao before insert on public.pesquisas_satisfacao
  for each row execute function public.preparar_pesquisa_satisfacao();

-- A pessoa retira a autorização a qualquer momento: o depoimento sai do site na hora.
create or replace function public.retirar_depoimento(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.pesquisas_satisfacao
     set autoriza_depoimento = false, publicado_em = null
   where id = p_id and autor_id = auth.uid();
  if not found then
    raise exception 'Resposta não encontrada' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.retirar_depoimento(uuid) from public, anon;
grant execute on function public.retirar_depoimento(uuid) to authenticated;

-- Equipe publica (ou tira) um depoimento da página inicial. Só publica o que foi autorizado.
create or replace function public.equipe_publicar_depoimento(p_id uuid, p_publicar boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then
    raise exception 'Só para a equipe' using errcode = '42501';
  end if;
  update public.pesquisas_satisfacao
     set publicado_em = case when p_publicar then now() else null end
   where id = p_id and (not p_publicar or (autoriza_depoimento and comentario <> ''));
  if not found then
    raise exception 'Esse comentário não foi autorizado como depoimento' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function public.equipe_publicar_depoimento(uuid, boolean) from public, anon;
grant execute on function public.equipe_publicar_depoimento(uuid, boolean) to authenticated;

-- Depoimentos para a página inicial: só autorizados + publicados, só texto e assinatura.
create or replace function public.depoimentos_publicos()
returns table (texto text, autor text)
language sql stable security definer set search_path = public as $$
  select
    s.comentario as texto,
    case
      when s.tipo_conta = 'contratante' then
        case when s.assinatura = 'nome' and coalesce(nullif(btrim(c.empresa), ''), nullif(btrim(c.nome), '')) is not null
             then coalesce(nullif(btrim(c.empresa), ''), btrim(c.nome))
             else 'Contratante' || coalesce(', ' || nullif(btrim(c.cidade), ''), '') end
      else
        case when s.assinatura = 'nome' and nullif(btrim(p.nome), '') is not null
             then btrim(p.nome) || coalesce(', ' || nullif(btrim(p.curso), ''), '')
             else 'Estudante' || coalesce(' de ' || nullif(btrim(p.curso), ''), ' da UNISAGRADO') end
    end as autor
  from public.pesquisas_satisfacao s
  left join public.contas c on c.id = s.autor_id
  left join public.perfis p on p.id = s.autor_id
  where s.autoriza_depoimento and s.publicado_em is not null and s.comentario <> ''
  order by s.publicado_em desc
  limit 6;
$$;
revoke all on function public.depoimentos_publicos() from public;
grant execute on function public.depoimentos_publicos() to anon, authenticated;

-- LGPD: a cópia dos dados passa a incluir as respostas da pesquisa.
-- (Mesma função de 20261124120000_lgpd_exportar_e_retencao.sql, com a linha 'pesquisas_de_satisfacao' a mais.)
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
    'visitas_ao_portfolio', jsonb_build_object(
      'total', (select count(*) from public.visitas_perfil vp where vp.perfil_id = v_uid),
      'observacao', 'Guardamos só a contagem por dia. Ninguém vê quem visitou.')
  ) into v;

  return v;
end;
$$;

revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
