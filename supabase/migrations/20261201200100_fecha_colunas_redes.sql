-- Fólium: parte 2 de 2. SÓ rode depois que o site novo (que lê redes e experiências pela função
-- contatos_perfis) estiver no ar e depois de 20261201200000_contatos_com_redes_e_limite.sql.
-- Tira links e experiencias da leitura direta da tabela: ninguém pega mais por fora da função.
-- (O dono continua vendo os próprios, pela função.)
revoke select (links, experiencias) on public.perfis from authenticated;
