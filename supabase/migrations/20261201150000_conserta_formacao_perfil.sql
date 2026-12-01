-- Conserto (01/12/2026): grau, início do curso e demais campos da ficha "Formação" não ficavam salvos.
--
-- O site grava e lê a coluna perfis.formacao. Se ela não existe, ou se o banco não deixa as contas
-- logadas lerem essa coluna, o grau e o início do curso somem e o selo "Portfólio completo" fica
-- "incompleto". Este arquivo garante, de uma vez só, a coluna, a regra de validação, a permissão de
-- leitura e recarrega o Supabase. Não apaga nem altera nenhum dado. Pode rodar mais de uma vez.
--
-- Rode no SQL Editor do Supabase: cole tudo (sem selecionar nada) e clique em Run.

alter table public.perfis add column if not exists formacao jsonb not null default '{}'::jsonb;

alter table public.perfis drop constraint if exists perfis_formacao_valida;
alter table public.perfis add constraint perfis_formacao_valida check (
  jsonb_typeof(formacao) = 'object'
  and pg_column_size(formacao) <= 8000
  and (formacao->'outras' is null or (jsonb_typeof(formacao->'outras') = 'array' and jsonb_array_length(formacao->'outras') <= 6))
);

-- A formação é pública como curso e semestre (migração 20261112000000 tirou a leitura de todas as colunas).
grant select (formacao) on public.perfis to authenticated;

-- Confere o resultado: deve voltar uma linha com ler_formacao = true.
select column_name as coluna,
       has_column_privilege('authenticated', 'public.perfis', 'formacao', 'select') as ler_formacao
  from information_schema.columns
 where table_schema = 'public' and table_name = 'perfis' and column_name = 'formacao';

notify pgrst, 'reload schema';
