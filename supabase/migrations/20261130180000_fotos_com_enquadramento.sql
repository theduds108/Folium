-- Fotos com enquadramento voltam a aparecer para quem não tem login (vitrine aberta e link público)
--
-- O enquadramento da foto (ponto de foco + zoom) é gravado junto com o endereço, depois do "#"
-- (ex.: https://…/fotos/<id>/foto.jpg#e=40,25,1.4). A regra que libera a foto para visitantes
-- comparava o endereço inteiro com o nome do arquivo, então quem ajustou o enquadramento ficava
-- sem foto (só o bloco colorido) para quem não estava logado. Agora a comparação ignora o que vem
-- depois de "#" ou "?". Nada novo fica público: continua valendo só para a foto de perfil e as
-- imagens das obras de portfólios publicados (com link público ou vitrine aberta).

create or replace function public.sem_sufixo(p_url text)
returns text
language sql immutable set search_path = public
as $$
  select split_part(split_part(coalesce(p_url, ''), '#', 1), '?', 1);
$$;
revoke all on function public.sem_sufixo(text) from public;
grant execute on function public.sem_sufixo(text) to anon, authenticated;

create or replace function public.foto_do_link_publico(p_nome text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfis p
    where p.id::text = split_part(p_nome, '/', 1) and p.publicado and (p.link_publico or public.vitrine_aberta())
      and (
        public.sem_sufixo(p.foto_url) like '%/fotos/' || p_nome
        or exists (
          select 1 from public.trabalhos t
          where t.perfil_id = p.id
            and (public.sem_sufixo(t.imagem_url) like '%/fotos/' || p_nome
                 or exists (select 1 from unnest(t.galeria) g where public.sem_sufixo(g) like '%/fotos/' || p_nome))
        )
      )
  );
$$;
revoke all on function public.foto_do_link_publico(text) from public;
grant execute on function public.foto_do_link_publico(text) to anon, authenticated;
