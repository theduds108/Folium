-- Fólium: parte 2 de 2. SÓ rode depois que o site novo estiver no ar e depois de
-- 20261201210000_contato_da_vaga_e_estagio_aprovado.sql.
-- Tira a coluna contato da leitura direta da tabela oportunidades (ela só sai pela função
-- contatos_das_vagas). Se um dia criar coluna nova em oportunidades, libere-a com
-- grant select (coluna) on public.oportunidades to authenticated;
do $$
declare v_cols text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position) into v_cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'oportunidades' and column_name <> 'contato';
  execute 'revoke select on public.oportunidades from authenticated';
  execute format('grant select (%s) on public.oportunidades to authenticated', v_cols);
end $$;
