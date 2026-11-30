-- Fólium: empresas parceiras com logo e depoimento (30/11/2026).
--
-- A equipe cadastra no painel /equipe (aba "Empresas parceiras"): nome, logo, depoimento, quem assina
-- o depoimento, se a empresa AUTORIZOU aparecer no site, como essa autorização foi dada e a ordem.
--
-- Quem vê o quê:
-- - A equipe (tabela "equipe") vê, cria, edita e exclui tudo.
-- - Visitantes e contas comuns NÃO leem a tabela. Veem só o que a função parceiras_publicas() entrega:
--   nome, logo, depoimento e assinatura das empresas marcadas como autorizadas, na ordem da equipe.
--   O registro da autorização (ex.: "e-mail de Fulana em 30/11") fica só com a equipe.
-- - O logo fica no bucket "fotos" (privado). Ele só abre para visitantes enquanto a empresa estiver
--   autorizada; desmarcou, o logo para de abrir na hora.
-- - Sem nenhuma empresa autorizada, a seção some do site (não há empresas de exemplo).
--
-- Pode rodar mais de uma vez sem problema.
-- Rode no SQL Editor do Supabase, sem texto selecionado, depois das migrações anteriores.

create table if not exists public.empresas_parceiras (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 2 and 80),
  logo_url text,
  depoimento text not null default '' check (length(depoimento) <= 400),
  -- Quem assina o depoimento, ex.: "Ana Souza, sócia da Agência X". Vazio = só o nome da empresa.
  depoimento_autor text not null default '' check (length(depoimento_autor) <= 100),
  autorizado boolean not null default false,
  -- Como a autorização foi dada (e-mail, termo assinado...). Só a equipe vê.
  autorizacao_registro text not null default '' check (length(autorizacao_registro) <= 300),
  autorizado_em timestamptz,
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

create index if not exists empresas_parceiras_ordem on public.empresas_parceiras (ordem, criado_em);

alter table public.empresas_parceiras enable row level security;

drop policy if exists "equipe le parceiras" on public.empresas_parceiras;
create policy "equipe le parceiras" on public.empresas_parceiras
  for select to authenticated using (public.eh_equipe());
drop policy if exists "equipe cria parceiras" on public.empresas_parceiras;
create policy "equipe cria parceiras" on public.empresas_parceiras
  for insert to authenticated with check (public.eh_equipe());
drop policy if exists "equipe edita parceiras" on public.empresas_parceiras;
create policy "equipe edita parceiras" on public.empresas_parceiras
  for update to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
drop policy if exists "equipe exclui parceiras" on public.empresas_parceiras;
create policy "equipe exclui parceiras" on public.empresas_parceiras
  for delete to authenticated using (public.eh_equipe());

revoke all on public.empresas_parceiras from anon;
grant select, insert, update, delete on public.empresas_parceiras to authenticated;

-- Data da autorização preenchida pelo banco: marcou "autorizado" agora = data de agora; desmarcou = vazio.
create or replace function public.preparar_empresa_parceira()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.nome := btrim(new.nome);
  new.depoimento := btrim(new.depoimento);
  new.depoimento_autor := btrim(new.depoimento_autor);
  new.autorizacao_registro := btrim(new.autorizacao_registro);
  if new.autorizado and (tg_op = 'INSERT' or not old.autorizado) then
    new.autorizado_em := now();
  elsif not new.autorizado then
    new.autorizado_em := null;
  else
    new.autorizado_em := old.autorizado_em;
  end if;
  if tg_op = 'INSERT' then
    new.criado_em := now();
  end if;
  return new;
end;
$$;
revoke all on function public.preparar_empresa_parceira() from public, anon, authenticated;

drop trigger if exists preparar_empresa_parceira on public.empresas_parceiras;
create trigger preparar_empresa_parceira before insert or update on public.empresas_parceiras
  for each row execute function public.preparar_empresa_parceira();

-- O que o site mostra: só empresas autorizadas, só nome, logo, depoimento e assinatura.
create or replace function public.parceiras_publicas()
returns table (nome text, logo_url text, depoimento text, depoimento_autor text)
language sql stable security definer set search_path = public as $$
  select e.nome, e.logo_url, e.depoimento, e.depoimento_autor
  from public.empresas_parceiras e
  where e.autorizado
  order by e.ordem, e.criado_em
  limit 24;
$$;
revoke all on function public.parceiras_publicas() from public;
grant execute on function public.parceiras_publicas() to anon, authenticated;

-- Logo de empresa autorizada abre para qualquer pessoa (é para isso que ele existe).
-- Vale só para o arquivo exato usado como logo de uma empresa autorizada.
create or replace function public.logo_de_parceira(p_nome text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.empresas_parceiras e
    where e.autorizado and public.sem_sufixo(e.logo_url) like '%/fotos/' || p_nome
  );
$$;
revoke all on function public.logo_de_parceira(text) from public;
grant execute on function public.logo_de_parceira(text) to anon, authenticated;

drop policy if exists "todos veem logo de parceira autorizada" on storage.objects;
create policy "todos veem logo de parceira autorizada" on storage.objects
  for select to anon, authenticated using (bucket_id = 'fotos' and public.logo_de_parceira(name));
