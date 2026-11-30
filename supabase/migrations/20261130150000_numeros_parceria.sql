-- Números públicos da página de parcerias (30/11/2026): só totais agregados.
--
-- Qualquer visitante pode chamar (anon), por isso a função devolve APENAS contagens:
-- nenhum nome, e-mail, id, curso individual ou data de cadastro de alguém.
-- Mesmas regras do painel da equipe (equipe_metricas), para os números baterem na reunião:
-- contas da equipe ficam de fora; visitas = visitas reais (1 por pessoa por dia, sem o dono);
-- vagas = só as aprovadas pela equipe.
create or replace function public.numeros_parceria()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'alunos', (select count(*) from public.contas c where c.tipo = 'colaborador'
                and not exists (select 1 from public.equipe e where e.id = c.id)),
    'contratantes', (select count(*) from public.contas c where c.tipo = 'contratante'
                and not exists (select 1 from public.equipe e where e.id = c.id)),
    'portfolios', (select count(*) from public.perfis p where p.publicado
                and not exists (select 1 from public.equipe e where e.id = p.id)),
    'trabalhos', (select count(*) from public.trabalhos t join public.perfis p on p.id = t.perfil_id
                where p.publicado and not exists (select 1 from public.equipe e where e.id = p.id)),
    'cursos', (select count(distinct lower(trim(p.curso))) from public.perfis p
                where p.publicado and trim(p.curso) <> ''
                and not exists (select 1 from public.equipe e where e.id = p.id)),
    'visitas', (select count(*) from public.visitas_perfil v
                where v.visitante not in (select id::text from public.equipe)),
    'vagas', (select count(*) from public.oportunidades o where o.status = 'aprovada')
  );
$$;
revoke all on function public.numeros_parceria() from public;
grant execute on function public.numeros_parceria() to anon, authenticated;
