-- Fólium: extras do Premium (01/12/2026).
--
-- 1. minhas_estatisticas_semanas(): visitas das últimas 8 semanas, por tipo de visitante.
--    SÓ NÚMEROS. Nunca devolve quem visitou. Só o Premium recebe os dados; conta grátis recebe vazio.
-- 2. iniciar_conversa: o limite de conversas novas por dia passa de 20 (grátis) para 40 (Premium).
--    As outras regras (3 mensagens antes da resposta, 10 por minuto, 60 por hora, só contratante aprovado,
--    bloqueios, suspensão) continuam iguais para todos.
--
-- Nada do essencial passa a ser pago: todo contratante aprovado continua começando conversas, só muda o teto diário.
-- 3. perfil_apoiador(slug): só diz se o portfólio publicado é de alguém Premium, para o selo "Apoiador Premium".
-- Pode rodar mais de uma vez sem problema.
-- Rode no SQL Editor do Supabase, sem texto selecionado, depois das migrações anteriores.

-- 1. Estatísticas por semana ----------------------------------------------------------------------

create or replace function public.minhas_estatisticas_semanas()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with semanas as (
    select g as n, current_date - (g * 7 + 6) as de, current_date - g * 7 as ate
      from generate_series(0, 7) g
  ),
  v as (select dia, tipo_visitante from public.visitas_perfil where perfil_id = auth.uid())
  select case when auth.uid() is not null and public.plano_de(auth.uid()) = 'premium' then
    (select coalesce(jsonb_agg(jsonb_build_object(
        'de', s.de,
        'ate', s.ate,
        'total', (select count(*) from v where v.dia between s.de and s.ate),
        'contratantes', (select count(*) from v where v.dia between s.de and s.ate and v.tipo_visitante = 'contratante'),
        'colaboradores', (select count(*) from v where v.dia between s.de and s.ate and v.tipo_visitante = 'colaborador')
      ) order by s.n desc), '[]'::jsonb) from semanas s)
  end;
$$;
revoke all on function public.minhas_estatisticas_semanas() from public, anon;
grant execute on function public.minhas_estatisticas_semanas() to authenticated;

-- 2. Limite diário de conversas novas: 20 grátis, 40 Premium ----------------------------------------

create or replace function public.iniciar_conversa(p_aluno uuid, p_texto text, p_oportunidade uuid default null)
returns uuid
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.tipo_de(v_uid) is distinct from 'contratante' or not public.pode_ver_contatos() then
    raise exception 'Só contratantes aprovados começam conversa' using errcode = '42501';
  end if;
  if public.conta_suspensa(v_uid) then
    raise exception 'Conta suspensa pela equipe do Fólium' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis p where p.id = p_aluno and p.publicado) or p_aluno = v_uid then
    raise exception 'Portfólio não encontrado' using errcode = 'P0002';
  end if;
  if public.bloqueio_entre(v_uid, p_aluno) then
    raise exception 'Conversa indisponivel' using errcode = 'P0001';
  end if;
  if p_oportunidade is not null
     and not exists (select 1 from public.oportunidades o where o.id = p_oportunidade and o.autor_id = v_uid) then
    p_oportunidade := null;
  end if;

  select id into v_id from public.conversas where contratante_id = v_uid and aluno_id = p_aluno;
  if v_id is null then
    if (select count(*) from public.conversas where contratante_id = v_uid and criada_em > now() - interval '24 hours') >= (case when public.plano_de(v_uid) = 'premium' then 40 else 20 end) then
      raise exception 'Muitas conversas seguidas' using errcode = 'P0001';
    end if;
    insert into public.conversas (contratante_id, aluno_id, oportunidade_id)
    values (v_uid, p_aluno, p_oportunidade) returning id into v_id;
  elsif p_oportunidade is not null then
    update public.conversas set oportunidade_id = p_oportunidade where id = v_id;
  end if;

  perform public.enviar_mensagem(v_id, p_texto);
  return v_id;
end;
$$;
revoke all on function public.iniciar_conversa(uuid, text, uuid) from public, anon;
grant execute on function public.iniciar_conversa(uuid, text, uuid) to authenticated;

-- 3. Selo "Apoiador Premium" no portfólio ----------------------------------------------------------
--
-- Diz só SE o dono de um portfólio PUBLICADO tem Premium em vigor (verdadeiro ou falso).
-- Não devolve e-mail, data de vencimento, valor nem nada da conta. Só para quem tem login.

create or replace function public.perfil_apoiador(p_slug text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.perfis p
     where p.slug = p_slug and p.publicado and public.plano_de(p.id) = 'premium'
  );
$$;
revoke all on function public.perfil_apoiador(text) from public, anon;
grant execute on function public.perfil_apoiador(text) to authenticated;
