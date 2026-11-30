-- Painel de métricas da equipe (30/11/2026): cadastros, visitas e vagas por semana, só números.
--
-- Só a equipe chama (eh_equipe). Não devolve nome, e-mail nem id de ninguém, só contagens.
-- Contas da própria equipe ficam de fora de tudo. Visitas = linhas de visitas_perfil, que já
-- passam pelos filtros de visita real (1 por pessoa por dia, dono excluído, limite por conexão).
-- Vagas = vagas aprovadas pela equipe (as pendentes e recusadas não contam como publicadas).
create or replace function public.equipe_metricas(p_semanas int default 12)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_n int := least(greatest(coalesce(p_semanas, 12), 1), 52);
  v_ini date := date_trunc('week', current_date)::date - (v_n - 1) * 7;
  v_semanas jsonb;
  v_totais jsonb;
begin
  if not public.eh_equipe() then raise exception 'Só para a equipe' using errcode = '42501'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'inicio', s.d,
      'alunos', (select count(*) from public.contas c where c.tipo = 'colaborador'
                  and c.criada_em::date >= s.d and c.criada_em::date < s.d + 7
                  and not exists (select 1 from public.equipe e where e.id = c.id)),
      'contratantes', (select count(*) from public.contas c where c.tipo = 'contratante'
                  and c.criada_em::date >= s.d and c.criada_em::date < s.d + 7
                  and not exists (select 1 from public.equipe e where e.id = c.id)),
      'visitas', (select count(*) from public.visitas_perfil v
                  where v.dia >= s.d and v.dia < s.d + 7 and v.visitante not in (select id::text from public.equipe)),
      'portfolios_visitados', (select count(distinct v.perfil_id) from public.visitas_perfil v
                  where v.dia >= s.d and v.dia < s.d + 7 and v.visitante not in (select id::text from public.equipe)),
      'vagas', (select count(*) from public.oportunidades o where o.status = 'aprovada'
                  and o.criada_em::date >= s.d and o.criada_em::date < s.d + 7)
    ) order by s.d), '[]'::jsonb)
  into v_semanas
  from generate_series(v_ini::timestamp, (v_ini + (v_n - 1) * 7)::timestamp, interval '7 days') as g(d0)
  cross join lateral (select g.d0::date as d) s;

  select jsonb_build_object(
    'alunos', (select count(*) from public.contas c where c.tipo = 'colaborador' and not exists (select 1 from public.equipe e where e.id = c.id)),
    'contratantes', (select count(*) from public.contas c where c.tipo = 'contratante' and not exists (select 1 from public.equipe e where e.id = c.id)),
    'portfolios', (select count(*) from public.perfis p where p.publicado and not exists (select 1 from public.equipe e where e.id = p.id)),
    'trabalhos', (select count(*) from public.trabalhos t join public.perfis p on p.id = t.perfil_id where not exists (select 1 from public.equipe e where e.id = p.id)),
    'visitas', (select count(*) from public.visitas_perfil v where v.visitante not in (select id::text from public.equipe)),
    'vagas', (select count(*) from public.oportunidades o where o.status = 'aprovada'),
    'desde', (select min(dia) from public.visitas_perfil)
  ) into v_totais;

  return jsonb_build_object('semanas', v_semanas, 'totais', v_totais);
end;
$$;
revoke all on function public.equipe_metricas(int) from public, anon;
grant execute on function public.equipe_metricas(int) to authenticated;
