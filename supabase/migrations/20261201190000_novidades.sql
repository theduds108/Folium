-- Fólium: novidades do app cadastradas pela equipe, sem mexer em código (01/12/2026).
--
-- A equipe escreve no painel /equipe (aba "Novidades"): data, título, texto, para quem é
-- (todos, alunos ou contratantes), um link opcional para uma página do próprio Fólium e se já
-- está publicada. A página /novidades e o selo "Novo" do menu juntam estas com as que já vêm no código.
--
-- Quem vê o quê:
-- - A equipe (tabela "equipe") vê, cria, edita e exclui tudo, inclusive rascunhos.
-- - Visitantes e contas comuns NÃO leem a tabela. Veem só o que a função novidades_publicas() entrega:
--   novidades marcadas como publicadas, com data de hoje ou anterior. Rascunho não aparece.
-- - Não há dado pessoal aqui: só textos escritos pela equipe para todo mundo ler.
-- - O link só aceita endereço interno (começa com "/"), então nunca leva para outro site.
--
-- Pode rodar mais de uma vez sem problema.
-- Rode no SQL Editor do Supabase, sem texto selecionado, depois das migrações anteriores.

create table if not exists public.novidades (
  id uuid primary key default gen_random_uuid(),
  data date not null default current_date,
  titulo text not null check (length(btrim(titulo)) between 3 and 80),
  texto text not null check (length(btrim(texto)) between 10 and 400),
  para text not null default 'todos' check (para in ('todos', 'colaborador', 'contratante')),
  -- Só páginas do Fólium: "/", "/talentos", "/meu-perfil/"... Nada de "//site.com" nem "https://".
  link_href text check (link_href is null or (link_href ~ '^/[A-Za-z0-9/_?=&#.-]*$' and link_href !~ '^//' and length(link_href) <= 120)),
  link_rotulo text check (link_rotulo is null or length(btrim(link_rotulo)) between 2 and 40),
  publicada boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists novidades_data on public.novidades (data desc, criado_em desc);

alter table public.novidades enable row level security;

drop policy if exists "equipe le novidades" on public.novidades;
create policy "equipe le novidades" on public.novidades
  for select to authenticated using (public.eh_equipe());
drop policy if exists "equipe cria novidades" on public.novidades;
create policy "equipe cria novidades" on public.novidades
  for insert to authenticated with check (public.eh_equipe());
drop policy if exists "equipe edita novidades" on public.novidades;
create policy "equipe edita novidades" on public.novidades
  for update to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
drop policy if exists "equipe exclui novidades" on public.novidades;
create policy "equipe exclui novidades" on public.novidades
  for delete to authenticated using (public.eh_equipe());

revoke all on public.novidades from anon;
grant select, insert, update, delete on public.novidades to authenticated;

-- Limpa espaços, deixa link e rótulo juntos (um sem o outro vira nenhum) e marca a hora da edição.
create or replace function public.preparar_novidade()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.titulo := btrim(new.titulo);
  new.texto := btrim(new.texto);
  new.link_href := nullif(btrim(coalesce(new.link_href, '')), '');
  new.link_rotulo := nullif(btrim(coalesce(new.link_rotulo, '')), '');
  if new.link_href is null or new.link_rotulo is null then
    new.link_href := null;
    new.link_rotulo := null;
  end if;
  if tg_op = 'INSERT' then
    new.criado_em := now();
  else
    new.criado_em := old.criado_em;
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;
revoke all on function public.preparar_novidade() from public, anon, authenticated;

drop trigger if exists preparar_novidade on public.novidades;
create trigger preparar_novidade before insert or update on public.novidades
  for each row execute function public.preparar_novidade();

-- O que o site mostra: só as publicadas, com data até hoje, mais recentes primeiro.
create or replace function public.novidades_publicas()
returns table (id uuid, data date, titulo text, texto text, para text, link_href text, link_rotulo text)
language sql stable security definer set search_path = public as $$
  select n.id, n.data, n.titulo, n.texto, n.para, n.link_href, n.link_rotulo
  from public.novidades n
  where n.publicada and n.data <= (now() at time zone 'America/Sao_Paulo')::date
  order by n.data desc, n.criado_em desc
  limit 60;
$$;
revoke all on function public.novidades_publicas() from public;
grant execute on function public.novidades_publicas() to anon, authenticated;
