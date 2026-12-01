-- Gestão de estágio (30/11/2026).
-- Rodar no SQL Editor do Supabase depois do merge (sem texto selecionado). Pode rodar mais de uma vez.
--
-- O Fólium NÃO é agente de integração de estágio e NÃO emite contrato com valor jurídico.
-- Ele só organiza o estágio para as duas partes:
--   1) estagios: a empresa (conta de contratante) registra o estágio de um aluno e o aluno aceita.
--      Guarda só dados do estágio (atividades, horas, datas, bolsa, supervisor, faculdade).
--      NÃO guarda CPF, RG, endereço nem CNPJ: o modelo de termo sai com esses espaços em branco.
--   2) Assinaturas: cada parte marca quando assinou o termo (aluno, empresa e faculdade).
--      O termo assinado fica com a faculdade e com a empresa, não no Fólium.
--   3) estagio_horas: o aluno anota as horas de cada semana e a empresa confirma.
--
-- Regras da Lei do Estágio (Lei 11.788/2008) checadas aqui no banco:
--   até 6 horas por dia e 30 por semana; no máximo 2 anos na mesma empresa;
--   estágio não obrigatório exige bolsa e auxílio-transporte; seguro contra acidentes pessoais.
--
-- Depende das migrações de 11/11 (combinados), 12/11 (barrar_suspensa, exigir_termos) e
-- 30/11 (mensagens: exportar_meus_dados com conversas). Rode a de mensagens ANTES desta.

-- 1. Estágios ----------------------------------------------------------------------------------------

create table if not exists public.estagios (
  id uuid primary key default gen_random_uuid(),
  contratante_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  perfil_id uuid not null references public.perfis (id) on delete cascade,
  oportunidade_id uuid references public.oportunidades (id) on delete set null,
  contratante_nome text not null default '' check (length(contratante_nome) <= 80),
  modalidade text not null check (modalidade in ('obrigatorio', 'nao_obrigatorio')),
  area text not null check (length(area) between 3 and 100),
  atividades text not null check (length(atividades) between 10 and 1500),
  instituicao text not null check (length(instituicao) between 2 and 120),
  curso text not null default '' check (length(curso) <= 100),
  supervisor text not null check (length(supervisor) between 3 and 120),
  horas_dia smallint not null check (horas_dia between 1 and 6),
  horas_semana smallint not null check (horas_semana between 1 and 30),
  inicio date not null,
  fim date not null,
  bolsa text not null default '' check (length(bolsa) <= 40),
  auxilio_transporte text not null default '' check (length(auxilio_transporte) <= 60),
  seguro boolean not null default false,
  status text not null default 'proposto' check (status in ('proposto', 'aceito', 'recusado', 'cancelado', 'encerrado')),
  termo_aluno_em timestamptz,
  termo_empresa_em timestamptz,
  termo_instituicao_em timestamptz,
  relatorio_em timestamptz,
  criado_em timestamptz not null default now(),
  aceito_em timestamptz,
  encerrado_em timestamptz,
  constraint estagio_datas check (fim > inicio and fim <= inicio + interval '2 years'),
  constraint estagio_horas_coerentes check (horas_semana <= horas_dia * 6),
  constraint estagio_bolsa check (modalidade = 'obrigatorio' or (bolsa <> '' and auxilio_transporte <> '')),
  constraint estagio_seguro check (seguro)
);
create index if not exists estagios_perfil on public.estagios (perfil_id, criado_em desc);
create index if not exists estagios_contratante on public.estagios (contratante_id, criado_em desc);
alter table public.estagios enable row level security;
revoke all on public.estagios from anon;
revoke update, delete on public.estagios from authenticated;

drop policy if exists "partes veem o estagio" on public.estagios;
create policy "partes veem o estagio" on public.estagios
  for select to authenticated using (perfil_id = auth.uid() or contratante_id = auth.uid());

drop policy if exists "empresa registra estagio" on public.estagios;
create policy "empresa registra estagio" on public.estagios
  for insert to authenticated with check (
    contratante_id = auth.uid()
    and status = 'proposto'
    and termo_aluno_em is null and termo_empresa_em is null and termo_instituicao_em is null
    and relatorio_em is null and aceito_em is null and encerrado_em is null
    and public.tipo_de(auth.uid()) = 'contratante'
    and exists (select 1 from public.perfis p where p.id = perfil_id and p.publicado)
    and (oportunidade_id is null or exists (
      select 1 from public.oportunidades o where o.id = oportunidade_id and o.autor_id = auth.uid()))
  );

-- O nome da empresa vem da conta (não do que o site mandar). Limite contra spam: 10 por dia.
create or replace function public.preencher_estagio()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select coalesce(nullif(c.empresa, ''), nullif(c.nome, ''), 'Empresa')
    into new.contratante_nome from public.contas c where c.id = new.contratante_id;
  new.contratante_nome := coalesce(new.contratante_nome, 'Empresa');
  new.criado_em := now();
  if (select count(*) from public.estagios
      where contratante_id = new.contratante_id and criado_em > now() - interval '24 hours') >= 10 then
    raise exception 'Muitos estágios seguidos';
  end if;
  return new;
end;
$$;
drop trigger if exists preencher_estagio on public.estagios;
create trigger preencher_estagio before insert on public.estagios
  for each row execute function public.preencher_estagio();

-- Conta suspensa não registra estágio; só registra quem aceitou os termos de uso.
drop trigger if exists barrar_suspensa on public.estagios;
create trigger barrar_suspensa before insert on public.estagios
  for each row execute function public.barrar_suspensa();
drop trigger if exists exigir_termos on public.estagios;
create trigger exigir_termos before insert on public.estagios
  for each row execute function public.exigir_termos();

-- Mudanças sempre pela função (ninguém edita os dados do estágio depois de registrado):
--   aluno:   aceitar | recusar (proposto)
--   empresa: cancelar (proposto) | relatorio (aceito: marca que mandou o relatório à faculdade)
--   os dois: assinei | desfazer_assinatura (a própria) | faculdade_assinou | desfazer_faculdade
--            encerrar (aceito)
create or replace function public.mudar_estagio(p_id uuid, p_acao text)
returns text
language plpgsql volatile security definer set search_path = public
as $$
declare
  e public.estagios;
  v_aluno boolean;
  v_ativo boolean;
begin
  select * into e from public.estagios where id = p_id for update;
  if not found or auth.uid() not in (e.perfil_id, e.contratante_id) then
    raise exception 'Estágio não encontrado' using errcode = 'P0002';
  end if;
  v_aluno := auth.uid() = e.perfil_id;
  v_ativo := e.status = 'aceito';

  if p_acao = 'aceitar' and e.status = 'proposto' and v_aluno then
    if not exists (select 1 from public.contas where id = auth.uid() and termos_aceitos_em is not null) then
      raise exception 'Aceite os termos de uso e o código de conduta antes de continuar' using errcode = 'P0001';
    end if;
    update public.estagios set status = 'aceito', aceito_em = now() where id = p_id;
  elsif p_acao = 'recusar' and e.status = 'proposto' and v_aluno then
    update public.estagios set status = 'recusado' where id = p_id;
  elsif p_acao = 'cancelar' and e.status = 'proposto' and not v_aluno then
    update public.estagios set status = 'cancelado' where id = p_id;
  elsif p_acao = 'encerrar' and v_ativo then
    update public.estagios set status = 'encerrado', encerrado_em = now() where id = p_id;
  elsif p_acao = 'relatorio' and v_ativo and not v_aluno then
    update public.estagios set relatorio_em = now() where id = p_id;
  elsif p_acao = 'assinei' and v_ativo then
    if v_aluno then update public.estagios set termo_aluno_em = now() where id = p_id;
    else update public.estagios set termo_empresa_em = now() where id = p_id; end if;
  elsif p_acao = 'desfazer_assinatura' and v_ativo then
    if v_aluno then update public.estagios set termo_aluno_em = null where id = p_id;
    else update public.estagios set termo_empresa_em = null where id = p_id; end if;
  elsif p_acao = 'faculdade_assinou' and v_ativo then
    update public.estagios set termo_instituicao_em = now() where id = p_id;
  elsif p_acao = 'desfazer_faculdade' and v_ativo then
    update public.estagios set termo_instituicao_em = null where id = p_id;
  else
    raise exception 'Essa mudança não é possível agora' using errcode = 'P0001';
  end if;

  select status into e.status from public.estagios where id = p_id;
  return e.status;
end;
$$;
revoke all on function public.mudar_estagio(uuid, text) from public, anon;
grant execute on function public.mudar_estagio(uuid, text) to authenticated;

-- 2. Frequência: horas por semana --------------------------------------------------------------------

create table if not exists public.estagio_horas (
  id uuid primary key default gen_random_uuid(),
  estagio_id uuid not null references public.estagios (id) on delete cascade,
  -- Segunda-feira da semana.
  semana date not null check (extract(isodow from semana) = 1),
  -- Aceita anotar mais que 30 para a verdade ficar registrada; o site avisa que passou do limite.
  horas numeric(4, 1) not null check (horas between 0 and 60),
  nota text not null default '' check (length(nota) <= 200),
  criado_em timestamptz not null default now(),
  confirmado_em timestamptz,
  unique (estagio_id, semana)
);
create index if not exists estagio_horas_estagio on public.estagio_horas (estagio_id, semana desc);
alter table public.estagio_horas enable row level security;
revoke all on public.estagio_horas from anon;
revoke update on public.estagio_horas from authenticated;

drop policy if exists "partes veem as horas" on public.estagio_horas;
create policy "partes veem as horas" on public.estagio_horas
  for select to authenticated using (exists (
    select 1 from public.estagios e
    where e.id = estagio_id and (e.perfil_id = auth.uid() or e.contratante_id = auth.uid())));

drop policy if exists "aluno anota horas" on public.estagio_horas;
create policy "aluno anota horas" on public.estagio_horas
  for insert to authenticated with check (
    confirmado_em is null
    and semana <= current_date
    and exists (
      select 1 from public.estagios e
      where e.id = estagio_id and e.perfil_id = auth.uid() and e.status = 'aceito'
        and semana >= date_trunc('week', e.inicio)::date and semana <= e.fim)
  );

drop policy if exists "aluno apaga horas nao confirmadas" on public.estagio_horas;
create policy "aluno apaga horas nao confirmadas" on public.estagio_horas
  for delete to authenticated using (
    confirmado_em is null
    and exists (select 1 from public.estagios e where e.id = estagio_id and e.perfil_id = auth.uid() and e.status = 'aceito'));

-- A empresa confirma (ou desfaz a confirmação de) uma semana.
create or replace function public.confirmar_horas(p_id uuid, p_confirmar boolean)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  update public.estagio_horas h
     set confirmado_em = case when p_confirmar then now() else null end
    from public.estagios e
   where h.id = p_id and e.id = h.estagio_id and e.contratante_id = auth.uid() and e.status in ('aceito', 'encerrado');
  if not found then
    raise exception 'Semana não encontrada' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.confirmar_horas(uuid, boolean) from public, anon;
grant execute on function public.confirmar_horas(uuid, boolean) to authenticated;

-- 3. LGPD: a cópia dos dados passa a incluir os estágios e as horas -----------------------------------
-- (Mesma função de 20261130210000_mensagens.sql, com as linhas 'estagios' e 'horas_de_estagio' a mais.)
create or replace function public.exportar_meus_dados()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v jsonb;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta para baixar seus dados.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'gerado_em', now(),
    'explicacao', 'Cópia dos dados que o Fólium guarda sobre você (LGPD, art. 18). Fotos, currículo e certificados ficam no seu portfólio e podem ser baixados por lá.',
    'login', (select jsonb_build_object('email', u.email, 'criado_em', u.created_at, 'ultimo_acesso', u.last_sign_in_at)
                from auth.users u where u.id = v_uid),
    'nome_de_usuario', (select n.nome from public.nomes_usuario n where n.id = v_uid),
    'conta', (select to_jsonb(c) from public.contas c where c.id = v_uid),
    'portfolio', (select to_jsonb(p) from public.perfis p where p.id = v_uid),
    'trabalhos', coalesce((select jsonb_agg(to_jsonb(t) order by t.ordem) from public.trabalhos t where t.perfil_id = v_uid), '[]'::jsonb),
    'trabalhos_em_collab', coalesce((select jsonb_agg(to_jsonb(cp)) from public.collab_participacoes cp where cp.coautor_id = v_uid), '[]'::jsonb),
    'interesses_em_vagas', coalesce((select jsonb_agg(to_jsonb(i)) from public.interesses i where i.perfil_id = v_uid), '[]'::jsonb),
    'vagas_publicadas', coalesce((select jsonb_agg(to_jsonb(o)) from public.oportunidades o where o.autor_id = v_uid), '[]'::jsonb),
    'talentos_salvos', coalesce((select jsonb_agg(to_jsonb(s)) from public.salvos s where s.contratante_id = v_uid), '[]'::jsonb),
    'convites', coalesce((select jsonb_agg(to_jsonb(cv)) from public.convites cv where cv.perfil_id = v_uid or cv.contratante_id = v_uid), '[]'::jsonb),
    'combinados', coalesce((select jsonb_agg(to_jsonb(cb)) from public.combinados cb where cb.perfil_id = v_uid or cb.contratante_id = v_uid), '[]'::jsonb),
    'estagios', coalesce((select jsonb_agg(to_jsonb(es)) from public.estagios es where es.perfil_id = v_uid or es.contratante_id = v_uid), '[]'::jsonb),
    'horas_de_estagio', coalesce((select jsonb_agg(to_jsonb(eh) order by eh.semana) from public.estagio_horas eh
                                   join public.estagios es on es.id = eh.estagio_id
                                  where es.perfil_id = v_uid or es.contratante_id = v_uid), '[]'::jsonb),
    'avaliacoes_que_escrevi', coalesce((select jsonb_agg(to_jsonb(a)) from public.avaliacoes a where a.autor_id = v_uid), '[]'::jsonb),
    'avaliacoes_que_recebi', coalesce((select jsonb_agg(to_jsonb(a) - 'autor_id') from public.avaliacoes a
                                        where a.alvo_id = v_uid and not a.oculta
                                          and public.avaliacao_revelada(a.combinado_id, a.criado_em)), '[]'::jsonb),
    'denuncias_e_pedidos_de_ajuda_que_enviei', coalesce((select jsonb_agg(to_jsonb(oc) - 'alvo_id') from public.ocorrencias oc where oc.autor_id = v_uid), '[]'::jsonb),
    'feedbacks', coalesce((select jsonb_agg(to_jsonb(f)) from public.feedbacks f where f.autor_id = v_uid), '[]'::jsonb),
    'pesquisas_de_satisfacao', coalesce((select jsonb_agg(to_jsonb(ps) order by ps.criado_em) from public.pesquisas_satisfacao ps where ps.autor_id = v_uid), '[]'::jsonb),
    'conversas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'conversa_id', c.id, 'criada_em', c.criada_em,
               'mensagens', coalesce((select jsonb_agg(jsonb_build_object(
                                 'de', case when m.autor_id = v_uid then 'você' else 'a outra pessoa' end,
                                 'texto', m.texto, 'em', m.criada_em) order by m.criada_em, m.id)
                               from public.mensagens m where m.conversa_id = c.id), '[]'::jsonb))
             order by c.criada_em)
        from public.conversas c where v_uid in (c.contratante_id, c.aluno_id)), '[]'::jsonb),
    'pessoas_que_bloqueei', (select count(*) from public.bloqueios b where b.quem_id = v_uid),
    'visitas_ao_portfolio', jsonb_build_object(
      'total', (select count(*) from public.visitas_perfil vp where vp.perfil_id = v_uid),
      'observacao', 'Guardamos só a contagem por dia. Ninguém vê quem visitou.')
  ) into v;

  return v;
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
