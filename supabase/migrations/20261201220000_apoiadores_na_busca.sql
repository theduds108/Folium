-- Fólium: selo "Em destaque" nos cartões de Talentos (aluno com Premium em vigor).
-- SÓ visual: a ordem da lista não muda. Devolve apenas os ids dos portfólios PUBLICADOS cujo dono
-- tem Premium em vigor (sim/não por portfólio). Nenhum dado da conta (vencimento, valor) sai daqui.
-- Só para quem tem login. Pode rodar mais de uma vez. Rode sem texto selecionado.
create or replace function public.apoiadores_publicados()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.perfis p
   where auth.uid() is not null and p.publicado and public.plano_de(p.id) = 'premium';
$$;
revoke all on function public.apoiadores_publicados() from public, anon;
grant execute on function public.apoiadores_publicados() to authenticated;
