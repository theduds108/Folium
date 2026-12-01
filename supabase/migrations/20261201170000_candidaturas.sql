-- Candidatura com um clique e status (30/11/2026).
--
-- O "Tenho interesse" vira candidatura: o aluno se candidata a uma vaga do mural com um toque
-- (a empresa recebe o portfólio que ele já deixou publicado) e acompanha o andamento:
--   enviada → vista → em_processo → encerrada (selecionada | nao_selecionada | vaga_encerrada)
--
-- Regras de dados:
--   * Continua a mesma tabela public.interesses (convites aceitos já gravam nela).
--   * Ninguém muda o status pela tabela: só pelas funções abaixo. O aluno não muda o próprio status;
--     só quem publicou a vaga muda, e só nas próprias vagas.
--   * A empresa vê só o que já é público para contas logadas (nome, curso, semestre, endereço do
--     portfólio). Contatos continuam pela regra de sempre (contratante aprovado pela equipe).
--   * Portfólio fora do ar não aparece para a empresa.
--   * Ao encerrar, a empresa escolhe um motivo pronto. Não há texto livre (nada de mensagem ofensiva).
--
-- Rodar no Supabase: SQL Editor → colar este arquivo inteiro → Run (sem nada selecionado).
-- Pode rodar mais de uma vez.

-- 1. Colunas ----------------------------------------------------------------------------------------

alter table public.interesses add column if not exists status text not null default 'enviada';
alter table public.interesses add column if not exists resultado text;
alter table public.interesses add column if not exists status_em timestamptz not null default now();
alter table public.interesses add column if not exists aluno_viu_em timestamptz not null default now();

alter table public.interesses drop constraint if exists interesses_status_check;
alter table public.interesses add constraint interesses_status_check
  check (status in ('enviada', 'vista', 'em_processo', 'encerrada'));
alter table public.interesses drop constraint if exists interesses_resultado_check;
alter table public.interesses add constraint interesses_resultado_check
  check (
    (status = 'encerrada' and resultado in ('selecionada', 'nao_selecionada', 'vaga_encerrada'))
    or (status <> 'encerrada' and resultado is null)
  );

create index if not exists interesses_perfil on public.interesses (perfil_id, criado_em desc);
create index if not exists interesses_vaga_status on public.interesses (oportunidade_id, status);

-- 2. Candidatura sempre nasce "enviada" -----------------------------------------------------------

create or replace function public.preparar_candidatura()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := 'enviada';
  new.resultado := null;
  new.criado_em := now();
  new.status_em := now();
  new.aluno_viu_em := now();
  return new;
end;
$$;
drop trigger if exists preparar_candidatura on public.interesses;
create trigger preparar_candidatura before insert on public.interesses
  for each row execute function public.preparar_candidatura();

-- Só dá para se candidatar a vaga que está no mural (aprovada).
drop policy if exists "aluno marca interesse" on public.interesses;
create policy "aluno marca interesse" on public.interesses
  for insert to authenticated with check (
    perfil_id = auth.uid()
    and coalesce(public.tipo_de(auth.uid()), 'colaborador') = 'colaborador'
    and exists (select 1 from public.oportunidades o where o.id = oportunidade_id and o.status = 'aprovada')
  );

-- Retirar a candidatura continua livre para o aluno (política "aluno desmarca interesse").
-- Nenhuma política de update: status só muda pelas funções.

-- 3. Aluno: minhas candidaturas -------------------------------------------------------------------

create or replace function public.minhas_candidaturas()
returns table (
  oportunidade_id uuid, titulo text, empresa text, tipo text, servico text, cidade text,
  contato text, vaga_no_mural boolean, status text, resultado text,
  criado_em timestamptz, status_em timestamptz, novidade boolean
)
language sql stable security definer set search_path = public
as $$
  select o.id, o.titulo, o.empresa, o.tipo, o.servico, o.cidade,
         case when o.status = 'aprovada' then o.contato else '' end,
         o.status = 'aprovada',
         i.status, i.resultado, i.criado_em, i.status_em,
         i.status_em > i.aluno_viu_em
    from public.interesses i
    join public.oportunidades o on o.id = i.oportunidade_id
   where i.perfil_id = auth.uid()
   order by i.status_em desc;
$$;
revoke all on function public.minhas_candidaturas() from public, anon;
grant execute on function public.minhas_candidaturas() to authenticated;

-- Aluno abriu "Minhas candidaturas": as mudanças de status já foram vistas (apaga a bolinha).
create or replace function public.ver_minhas_candidaturas()
returns void
language sql volatile security definer set search_path = public
as $$
  update public.interesses set aluno_viu_em = now()
   where perfil_id = auth.uid() and status_em > aluno_viu_em;
$$;
revoke all on function public.ver_minhas_candidaturas() from public, anon;
grant execute on function public.ver_minhas_candidaturas() to authenticated;

-- 4. Contratante: candidatos de uma vaga ----------------------------------------------------------

-- Abre a lista de candidatos de uma vaga própria. Quem ainda estava "enviada" passa a "vista".
create or replace function public.abrir_candidatos(p_vaga uuid)
returns table (
  perfil_id uuid, nome text, slug text, curso text, semestre int,
  status text, resultado text, criado_em timestamptz, status_em timestamptz
)
language plpgsql volatile security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.oportunidades o where o.id = p_vaga and o.autor_id = auth.uid()) then
    raise exception 'Vaga não encontrada' using errcode = 'P0002';
  end if;
  if not public.conta_suspensa(auth.uid()) then
    update public.interesses i set status = 'vista', status_em = now()
     where i.oportunidade_id = p_vaga and i.status = 'enviada'
       and exists (select 1 from public.perfis p where p.id = i.perfil_id and p.publicado);
  end if;
  return query
    select p.id, p.nome, p.slug, p.curso, p.semestre, i.status, i.resultado, i.criado_em, i.status_em
      from public.interesses i
      join public.perfis p on p.id = i.perfil_id and p.publicado
     where i.oportunidade_id = p_vaga
     order by i.criado_em desc;
end;
$$;
revoke all on function public.abrir_candidatos(uuid) from public, anon;
grant execute on function public.abrir_candidatos(uuid) to authenticated;

-- Muda o status de um candidato. Só quem publicou a vaga; conta suspensa não muda.
create or replace function public.mudar_candidatura(p_vaga uuid, p_perfil uuid, p_status text, p_resultado text default null)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.oportunidades o where o.id = p_vaga and o.autor_id = auth.uid()) then
    raise exception 'Vaga não encontrada' using errcode = 'P0002';
  end if;
  if public.conta_suspensa(auth.uid()) then
    raise exception 'Conta suspensa pela equipe do Fólium' using errcode = '42501';
  end if;
  if p_status not in ('vista', 'em_processo', 'encerrada') then
    raise exception 'Status inválido' using errcode = 'P0001';
  end if;
  if p_status = 'encerrada' and coalesce(p_resultado, '') not in ('selecionada', 'nao_selecionada', 'vaga_encerrada') then
    raise exception 'Escolha como a candidatura terminou' using errcode = 'P0001';
  end if;
  update public.interesses
     set status = p_status,
         resultado = case when p_status = 'encerrada' then p_resultado else null end,
         status_em = now()
   where oportunidade_id = p_vaga and perfil_id = p_perfil
     and (status is distinct from p_status or resultado is distinct from (case when p_status = 'encerrada' then p_resultado else null end));
  if not found and not exists (select 1 from public.interesses where oportunidade_id = p_vaga and perfil_id = p_perfil) then
    raise exception 'Candidatura não encontrada (o aluno pode ter retirado)' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.mudar_candidatura(uuid, uuid, text, text) from public, anon;
grant execute on function public.mudar_candidatura(uuid, uuid, text, text) to authenticated;
