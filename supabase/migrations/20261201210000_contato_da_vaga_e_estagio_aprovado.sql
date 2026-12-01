-- Fólium: parte 1 de 2. Pode rodar já; não quebra o site atual.
-- (A segunda parte, 20261201210100_fecha_contato_da_vaga.sql, só depois do site novo no ar.)
--
-- 1) Contato da vaga (e-mail ou telefone da empresa) deixa de ir para qualquer conta logada.
--    Quem pode ver: o dono da vaga, a equipe, o aluno que se candidatou e o aluno convidado.
-- 2) Estágio só pode ser registrado por contratante aprovado (como convites, propostas e mensagens).

create or replace function public.contatos_das_vagas(p_ids uuid[])
returns table (id uuid, contato text)
language sql stable security definer set search_path = public
as $$
  select o.id, o.contato
    from public.oportunidades o
   where o.id = any(p_ids)
     and auth.uid() is not null
     and (
       o.autor_id = auth.uid()
       or public.eh_equipe()
       or exists (select 1 from public.interesses i where i.oportunidade_id = o.id and i.perfil_id = auth.uid())
       or exists (select 1 from public.convites c where c.oportunidade_id = o.id and c.perfil_id = auth.uid())
     );
$$;
revoke all on function public.contatos_das_vagas(uuid[]) from public, anon;
grant execute on function public.contatos_das_vagas(uuid[]) to authenticated;

-- 2) Estágio: exige contratante aprovado.
alter policy "empresa registra estagio" on public.estagios
  with check (
    contratante_id = auth.uid()
    and status = 'proposto'
    and termo_aluno_em is null and termo_empresa_em is null and termo_instituicao_em is null
    and relatorio_em is null and aceito_em is null and encerrado_em is null
    and public.tipo_de(auth.uid()) = 'contratante'
    and public.pode_ver_contatos()
    and exists (select 1 from public.perfis p where p.id = perfil_id and p.publicado)
    and (oportunidade_id is null or exists (
      select 1 from public.oportunidades o where o.id = oportunidade_id and o.autor_id = auth.uid()))
  );
