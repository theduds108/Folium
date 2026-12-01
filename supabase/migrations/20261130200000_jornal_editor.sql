-- Jornal do Fólium: editor da equipe, crédito, imagem, prévia grátis e destaques da semana (30/11/2026).
--
-- Rode inteiro no SQL Editor do Supabase (sem texto selecionado). Pode rodar mais de uma vez.
--
-- 1. Matérias ganham: curso do autor (crédito), texto alternativo da imagem e a marca "prévia grátis".
-- 2. A equipe (tabela "equipe") vê, cria, edita e exclui matérias, inclusive rascunhos.
-- 3. Qualquer conta logada lê as matérias publicadas marcadas como prévia (do seu tipo ou de "todos").
--    O texto das demais continua só para o Premium.
-- 4. Tabela jornal_destaques: o talento e a vaga da semana escolhidos pela equipe.

alter table public.jornal_materias add column if not exists autor_curso text not null default '' check (length(autor_curso) <= 80);
alter table public.jornal_materias add column if not exists imagem_alt text not null default '' check (length(imagem_alt) <= 200);
alter table public.jornal_materias add column if not exists previa boolean not null default false;

grant select, insert, update, delete on public.jornal_materias to authenticated;

drop policy if exists "conta le previa do jornal" on public.jornal_materias;
create policy "conta le previa do jornal" on public.jornal_materias
  for select to authenticated using (
    publicada and previa
    and (publico = 'todos' or publico = public.tipo_de(auth.uid()))
  );

drop policy if exists "equipe le materias" on public.jornal_materias;
create policy "equipe le materias" on public.jornal_materias
  for select to authenticated using (public.eh_equipe());
drop policy if exists "equipe cria materias" on public.jornal_materias;
create policy "equipe cria materias" on public.jornal_materias
  for insert to authenticated with check (public.eh_equipe());
drop policy if exists "equipe edita materias" on public.jornal_materias;
create policy "equipe edita materias" on public.jornal_materias
  for update to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
drop policy if exists "equipe exclui materias" on public.jornal_materias;
create policy "equipe exclui materias" on public.jornal_materias
  for delete to authenticated using (public.eh_equipe());

-- Destaques da semana --------------------------------------------------------
create table if not exists public.jornal_destaques (
  tipo text not null check (tipo in ('talento', 'vaga')),
  -- Segunda-feira da edição.
  semana date not null,
  -- Talento: endereço (slug) do portfólio. Vaga: id da vaga.
  ref text not null check (length(ref) between 1 and 120),
  escolhido_em timestamptz not null default now(),
  primary key (tipo, semana)
);
alter table public.jornal_destaques enable row level security;
revoke all on public.jornal_destaques from anon;
grant select, insert, update, delete on public.jornal_destaques to authenticated;

drop policy if exists "logados leem destaques" on public.jornal_destaques;
create policy "logados leem destaques" on public.jornal_destaques
  for select to authenticated using (true);
drop policy if exists "equipe escolhe destaques" on public.jornal_destaques;
create policy "equipe escolhe destaques" on public.jornal_destaques
  for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
