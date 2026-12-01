-- Talentos com ordem estável (01/12/2026)
-- Antes: a lista de Talentos vinha por atualizado_em, então qualquer alteração mínima no perfil
-- jogava a pessoa para o topo e empurrava os outros (inclusive quem acabou de entrar).
-- Agora: quem entrou no Fólium mais recentemente aparece primeiro (criado_em), com o id desempatando.
-- A posição de cada um só muda quando chega gente nova. O site (lib/repositorio.ts) já usa essa ordem
-- para quem está logado; este SQL faz o mesmo na vitrine aberta (visitante sem conta, se estiver ligada).
-- Não mexe em permissões: a função continua devolvendo null quando a vitrine está fechada.

create or replace function public.vitrine_publica()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when not public.vitrine_aberta() then null else coalesce((
    select jsonb_agg(x.item order by x.criado_em desc, x.id)
    from (
      select p.criado_em, p.id, jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'nome', p.nome, 'curso', p.curso, 'semestre', p.semestre,
        'cidade', p.cidade, 'bio', p.bio, 'titulo', p.titulo, 'sobre_longo', p.sobre_longo,
        'conclusao', p.conclusao, 'formacao', p.formacao, 'servicos', p.servicos, 'habilidades', p.habilidades,
        'valor_referencia', p.valor_referencia, 'modalidades', p.modalidades, 'tipos_vaga', p.tipos_vaga,
        'foto_url', p.foto_url, 'disponivel', p.disponivel, 'idiomas', p.idiomas,
        'trabalhos', coalesce((
          select jsonb_agg(jsonb_build_object(
            'titulo', t.titulo, 'tipo', t.tipo, 'descricao', t.descricao, 'imagem_url', t.imagem_url,
            'ordem', t.ordem, 'cliente', t.cliente, 'ano', t.ano, 'link', t.link, 'papel', t.papel,
            'galeria', t.galeria, 'coautores', t.coautores) order by t.ordem)
          from public.trabalhos t where t.perfil_id = p.id), '[]'::jsonb)
      ) as item
      from public.perfis p
      where p.publicado
      order by p.criado_em desc, p.id
      limit 200
    ) x
  ), '[]'::jsonb) end;
$$;
revoke all on function public.vitrine_publica() from public;
grant execute on function public.vitrine_publica() to anon, authenticated;
