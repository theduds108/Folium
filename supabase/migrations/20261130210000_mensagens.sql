-- Mensagens entre contratante e aluno, dentro do Fólium (30/11/2026).
--
-- Regras (decididas pela Duda em 30/11):
--   * Só contratante APROVADO pela equipe começa uma conversa. O aluno responde.
--   * Ninguém vê e-mail nem telefone de ninguém aqui: a conversa mostra só nome (e foto do aluno).
--   * Só as duas pessoas da conversa leem as mensagens (RLS). Nem a equipe lê, a não ser o trecho
--     que vai junto quando alguém DENUNCIA a conversa (a pessoa que denuncia é avisada disso).
--   * Bloquear: qualquer um dos dois bloqueia o outro. Bloqueado não manda mensagem, convite nem combinado.
--   * Contra spam: até 20 conversas novas por contratante a cada 24 h; até 3 mensagens do contratante
--     antes de o aluno responder; até 10 mensagens por minuto e 60 por hora por pessoa.
--   * Conta suspensa não manda mensagem; é preciso ter aceitado os termos e o código de conduta.
--   * Conversa sem mensagem nova há 2 anos é apagada na limpeza diária (LGPD: não guardar sem motivo).
--
-- Rodar no SQL Editor do Supabase (sem texto selecionado), depois de todos os SQL anteriores.
-- Pode rodar mais de uma vez sem problema.

-- 1. Tabelas ----------------------------------------------------------------------------------------

create table if not exists public.conversas (
  id uuid primary key default gen_random_uuid(),
  contratante_id uuid not null references auth.users (id) on delete cascade,
  aluno_id uuid not null references auth.users (id) on delete cascade,
  -- Vaga que motivou o contato (opcional, só do próprio contratante).
  oportunidade_id uuid references public.oportunidades (id) on delete set null,
  criada_em timestamptz not null default now(),
  ultima_em timestamptz not null default now(),
  -- Até quando cada lado já leu (para o aviso de mensagem nova).
  lida_contratante_em timestamptz not null default now(),
  lida_aluno_em timestamptz,
  unique (contratante_id, aluno_id),
  check (contratante_id <> aluno_id)
);
create index if not exists conversas_contratante on public.conversas (contratante_id, ultima_em desc);
create index if not exists conversas_aluno on public.conversas (aluno_id, ultima_em desc);

create table if not exists public.mensagens (
  id bigint generated always as identity primary key,
  conversa_id uuid not null references public.conversas (id) on delete cascade,
  autor_id uuid not null references auth.users (id) on delete cascade,
  texto text not null check (length(btrim(texto)) between 1 and 2000),
  criada_em timestamptz not null default now()
);
create index if not exists mensagens_conversa on public.mensagens (conversa_id, criada_em);
create index if not exists mensagens_autor on public.mensagens (autor_id, criada_em desc);

create table if not exists public.bloqueios (
  quem_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bloqueado_id uuid not null references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (quem_id, bloqueado_id),
  check (quem_id <> bloqueado_id)
);
create index if not exists bloqueios_bloqueado on public.bloqueios (bloqueado_id);

-- Ninguém grava direto nas tabelas: tudo passa pelas funções abaixo, que conferem as regras.
alter table public.conversas enable row level security;
alter table public.mensagens enable row level security;
alter table public.bloqueios enable row level security;
revoke all on public.conversas, public.mensagens, public.bloqueios from anon, authenticated;
grant select on public.conversas, public.mensagens, public.bloqueios to authenticated;

drop policy if exists "partes veem a conversa" on public.conversas;
create policy "partes veem a conversa" on public.conversas
  for select to authenticated using (auth.uid() in (contratante_id, aluno_id));

drop policy if exists "partes leem as mensagens" on public.mensagens;
create policy "partes leem as mensagens" on public.mensagens
  for select to authenticated using (
    exists (select 1 from public.conversas c
            where c.id = conversa_id and auth.uid() in (c.contratante_id, c.aluno_id))
  );

drop policy if exists "cada um ve quem bloqueou" on public.bloqueios;
create policy "cada um ve quem bloqueou" on public.bloqueios
  for select to authenticated using (quem_id = auth.uid());

-- 2. Bloqueio ----------------------------------------------------------------------------------------

create or replace function public.bloqueio_entre(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.bloqueios
                  where (quem_id = a and bloqueado_id = b) or (quem_id = b and bloqueado_id = a));
$$;
revoke all on function public.bloqueio_entre(uuid, uuid) from public, anon, authenticated;

-- Quem foi bloqueado também não manda convite nem proposta de combinado para quem bloqueou.
create or replace function public.barrar_bloqueado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.bloqueio_entre(new.contratante_id, new.perfil_id) then
    raise exception 'Conversa indisponivel' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.barrar_bloqueado() from public, anon, authenticated;
drop trigger if exists barrar_bloqueado on public.convites;
create trigger barrar_bloqueado before insert on public.convites
  for each row execute function public.barrar_bloqueado();
drop trigger if exists barrar_bloqueado on public.combinados;
create trigger barrar_bloqueado before insert on public.combinados
  for each row execute function public.barrar_bloqueado();

-- Bloquear ou desbloquear a outra pessoa de uma conversa.
create or replace function public.bloquear_na_conversa(p_conversa uuid, p_bloquear boolean)
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare
  c public.conversas;
  v_outro uuid;
begin
  select * into c from public.conversas where id = p_conversa;
  if not found or auth.uid() is null or auth.uid() not in (c.contratante_id, c.aluno_id) then
    raise exception 'Conversa não encontrada' using errcode = 'P0002';
  end if;
  v_outro := case when auth.uid() = c.aluno_id then c.contratante_id else c.aluno_id end;
  if p_bloquear then
    insert into public.bloqueios (quem_id, bloqueado_id) values (auth.uid(), v_outro) on conflict do nothing;
  else
    delete from public.bloqueios where quem_id = auth.uid() and bloqueado_id = v_outro;
  end if;
end;
$$;
revoke all on function public.bloquear_na_conversa(uuid, boolean) from public, anon;
grant execute on function public.bloquear_na_conversa(uuid, boolean) to authenticated;

-- 3. Enviar ------------------------------------------------------------------------------------------

create or replace function public.enviar_mensagem(p_conversa uuid, p_texto text)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  c public.conversas;
  v_uid uuid := auth.uid();
  v_texto text := btrim(coalesce(p_texto, ''));
  m public.mensagens;
begin
  select * into c from public.conversas where id = p_conversa for update;
  if not found or v_uid is null or v_uid not in (c.contratante_id, c.aluno_id) then
    raise exception 'Conversa não encontrada' using errcode = 'P0002';
  end if;
  if public.conta_suspensa(v_uid) then
    raise exception 'Conta suspensa pela equipe do Fólium' using errcode = '42501';
  end if;
  if not exists (select 1 from public.contas where id = v_uid and termos_aceitos_em is not null) then
    raise exception 'Aceite os termos de uso e o código de conduta antes de continuar' using errcode = 'P0001';
  end if;
  if public.bloqueio_entre(c.contratante_id, c.aluno_id) then
    raise exception 'Conversa indisponivel' using errcode = 'P0001';
  end if;
  if length(v_texto) < 1 or length(v_texto) > 2000 then
    raise exception 'Mensagem vazia ou longa demais' using errcode = 'P0001';
  end if;
  -- Contratante: até 3 mensagens antes de o aluno responder pela primeira vez.
  if v_uid = c.contratante_id
     and not exists (select 1 from public.mensagens where conversa_id = c.id and autor_id = c.aluno_id)
     and (select count(*) from public.mensagens where conversa_id = c.id and autor_id = v_uid) >= 3 then
    raise exception 'Espere a resposta' using errcode = 'P0001';
  end if;
  if (select count(*) from public.mensagens where autor_id = v_uid and criada_em > now() - interval '1 minute') >= 10
     or (select count(*) from public.mensagens where autor_id = v_uid and criada_em > now() - interval '1 hour') >= 60 then
    raise exception 'Muitas mensagens seguidas' using errcode = 'P0001';
  end if;

  insert into public.mensagens (conversa_id, autor_id, texto) values (c.id, v_uid, v_texto) returning * into m;
  update public.conversas
     set ultima_em = m.criada_em,
         lida_contratante_em = case when v_uid = c.contratante_id then m.criada_em else lida_contratante_em end,
         lida_aluno_em = case when v_uid = c.aluno_id then m.criada_em else lida_aluno_em end
   where id = c.id;
  return jsonb_build_object('id', m.id, 'minha', true, 'texto', m.texto, 'criada_em', m.criada_em);
end;
$$;
revoke all on function public.enviar_mensagem(uuid, text) from public, anon;
grant execute on function public.enviar_mensagem(uuid, text) to authenticated;

-- Contratante aprovado começa (ou continua) a conversa com um aluno de portfólio publicado.
-- Devolve o id da conversa.
create or replace function public.iniciar_conversa(p_aluno uuid, p_texto text, p_oportunidade uuid default null)
returns uuid
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.tipo_de(v_uid) is distinct from 'contratante' or not public.pode_ver_contatos() then
    raise exception 'Só contratantes aprovados começam conversa' using errcode = '42501';
  end if;
  if public.conta_suspensa(v_uid) then
    raise exception 'Conta suspensa pela equipe do Fólium' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis p where p.id = p_aluno and p.publicado) or p_aluno = v_uid then
    raise exception 'Portfólio não encontrado' using errcode = 'P0002';
  end if;
  if public.bloqueio_entre(v_uid, p_aluno) then
    raise exception 'Conversa indisponivel' using errcode = 'P0001';
  end if;
  if p_oportunidade is not null
     and not exists (select 1 from public.oportunidades o where o.id = p_oportunidade and o.autor_id = v_uid) then
    p_oportunidade := null;
  end if;

  select id into v_id from public.conversas where contratante_id = v_uid and aluno_id = p_aluno;
  if v_id is null then
    if (select count(*) from public.conversas where contratante_id = v_uid and criada_em > now() - interval '24 hours') >= 20 then
      raise exception 'Muitas conversas seguidas' using errcode = 'P0001';
    end if;
    insert into public.conversas (contratante_id, aluno_id, oportunidade_id)
    values (v_uid, p_aluno, p_oportunidade) returning id into v_id;
  elsif p_oportunidade is not null then
    update public.conversas set oportunidade_id = p_oportunidade where id = v_id;
  end if;

  perform public.enviar_mensagem(v_id, p_texto);
  return v_id;
end;
$$;
revoke all on function public.iniciar_conversa(uuid, text, uuid) from public, anon;
grant execute on function public.iniciar_conversa(uuid, text, uuid) to authenticated;

-- 4. Ler ---------------------------------------------------------------------------------------------

-- Caixa de entrada: uma linha por conversa, com o nome da outra parte (nunca e-mail ou telefone).
create or replace function public.minhas_conversas()
returns table (
  id uuid, sou_contratante boolean, outro_id uuid, outro_nome text, outro_slug text, outro_foto text,
  vaga_titulo text, ultima_texto text, ultima_minha boolean, ultima_em timestamptz,
  nao_lidas int, bloqueei boolean, pode_escrever boolean, espera_resposta boolean
)
language sql stable security definer set search_path = public
as $$
  select c.id,
         auth.uid() = c.contratante_id,
         case when auth.uid() = c.contratante_id then c.aluno_id else c.contratante_id end,
         case when auth.uid() = c.contratante_id
              then coalesce((select p.nome from public.perfis p where p.id = c.aluno_id), 'Aluno')
              else coalesce((select coalesce(nullif(k.empresa, ''), nullif(k.nome, '')) from public.contas k where k.id = c.contratante_id), 'Contratante') end,
         case when auth.uid() = c.contratante_id then (select p.slug from public.perfis p where p.id = c.aluno_id and p.publicado) end,
         case when auth.uid() = c.contratante_id then (select p.foto_url from public.perfis p where p.id = c.aluno_id and p.publicado) end,
         (select o.titulo from public.oportunidades o where o.id = c.oportunidade_id),
         u.texto,
         u.autor_id = auth.uid(),
         c.ultima_em,
         (select count(*)::int from public.mensagens m
           where m.conversa_id = c.id and m.autor_id <> auth.uid()
             and m.criada_em > coalesce(case when auth.uid() = c.contratante_id then c.lida_contratante_em else c.lida_aluno_em end, '-infinity')),
         exists (select 1 from public.bloqueios b
                  where b.quem_id = auth.uid()
                    and b.bloqueado_id = case when auth.uid() = c.contratante_id then c.aluno_id else c.contratante_id end),
         not public.bloqueio_entre(c.contratante_id, c.aluno_id) and not public.conta_suspensa(auth.uid()),
         auth.uid() = c.contratante_id
           and not exists (select 1 from public.mensagens m where m.conversa_id = c.id and m.autor_id = c.aluno_id)
           and (select count(*) from public.mensagens m where m.conversa_id = c.id and m.autor_id = c.contratante_id) >= 3
    from public.conversas c
    left join lateral (
      select m.texto, m.autor_id from public.mensagens m where m.conversa_id = c.id order by m.criada_em desc, m.id desc limit 1
    ) u on true
   where auth.uid() in (c.contratante_id, c.aluno_id)
   order by c.ultima_em desc
   limit 200;
$$;
revoke all on function public.minhas_conversas() from public, anon;
grant execute on function public.minhas_conversas() to authenticated;

-- Mensagens de uma conversa (as 300 mais recentes) e marca como lida para quem abriu.
create or replace function public.ler_conversa(p_conversa uuid)
returns table (id bigint, minha boolean, texto text, criada_em timestamptz)
language plpgsql volatile security definer set search_path = public
as $$
declare
  c public.conversas;
begin
  select * into c from public.conversas x where x.id = p_conversa;
  if not found or auth.uid() is null or auth.uid() not in (c.contratante_id, c.aluno_id) then
    raise exception 'Conversa não encontrada' using errcode = 'P0002';
  end if;
  update public.conversas x
     set lida_contratante_em = case when auth.uid() = c.contratante_id then now() else x.lida_contratante_em end,
         lida_aluno_em = case when auth.uid() = c.aluno_id then now() else x.lida_aluno_em end
   where x.id = c.id;
  return query
    select * from (
      select m.id, m.autor_id = auth.uid(), m.texto, m.criada_em
        from public.mensagens m where m.conversa_id = c.id
       order by m.criada_em desc, m.id desc limit 300
    ) r order by r.criada_em, r.id;
end;
$$;
revoke all on function public.ler_conversa(uuid) from public, anon;
grant execute on function public.ler_conversa(uuid) to authenticated;

-- Total de mensagens novas (o número no envelope do cabeçalho).
create or replace function public.mensagens_nao_lidas()
returns int
language sql stable security definer set search_path = public
as $$
  select count(*)::int
    from public.conversas c join public.mensagens m on m.conversa_id = c.id
   where auth.uid() in (c.contratante_id, c.aluno_id)
     and m.autor_id <> auth.uid()
     and m.criada_em > coalesce(case when auth.uid() = c.contratante_id then c.lida_contratante_em else c.lida_aluno_em end, '-infinity');
$$;
revoke all on function public.mensagens_nao_lidas() from public, anon;
grant execute on function public.mensagens_nao_lidas() to authenticated;

-- 5. Denúncia de uma conversa ------------------------------------------------------------------------
-- A denúncia leva junto as últimas 50 mensagens (trecho_conversa), para a equipe ler o que aconteceu
-- mesmo se a outra pessoa apagar a conta. Quem é denunciado nunca vê esse trecho nem o relato.

alter table public.ocorrencias add column if not exists conversa_id uuid references public.conversas (id) on delete set null;
alter table public.ocorrencias add column if not exists trecho_conversa jsonb not null default '[]'::jsonb;

alter table public.ocorrencias drop constraint if exists ocorrencias_origem_check;
alter table public.ocorrencias add constraint ocorrencias_origem_check
  check (origem in ('combinado', 'convite', 'vaga', 'perfil', 'conversa'));

drop policy if exists "parte registra ocorrencia" on public.ocorrencias;
create policy "parte registra ocorrencia" on public.ocorrencias
  for insert to authenticated with check (
    autor_id = auth.uid()
    and (
      (
        origem = 'combinado'
        and exists (
          select 1 from public.combinados c
          where c.id = combinado_id
            and auth.uid() in (c.perfil_id, c.contratante_id)
            and (
              (tipo = 'ajuda' and auth.uid() = c.perfil_id and c.status in ('aceito', 'pausado'))
              or (tipo = 'denuncia' and c.status in ('aceito', 'pausado', 'concluido', 'cancelado'))
            )
        )
      )
      or (
        origem in ('convite', 'vaga', 'perfil', 'conversa')
        and tipo = 'denuncia'
        and combinado_id is null
        and alvo_id is not null
        and alvo_id <> auth.uid()
      )
    )
  );

-- Mesma função de 20261114120000_denuncia_antes_do_combinado.sql, com o caso "conversa" a mais
-- e o trecho da conversa preenchido só pelo banco (o site não consegue inventar um trecho).
create or replace function public.preencher_ocorrencia()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c public.combinados;
  v public.convites;
  o public.oportunidades;
  cv public.conversas;
  v_titulo text;
  v_nome text;
begin
  new.trecho_conversa := '[]'::jsonb;
  if new.combinado_id is not null then
    select * into c from public.combinados where id = new.combinado_id;
    if not found then raise exception 'Combinado não encontrado' using errcode = 'P0002'; end if;
    new.origem := 'combinado';
    new.convite_id := null;
    new.oportunidade_id := null;
    new.conversa_id := null;
    new.autor_lado := case when new.autor_id = c.perfil_id then 'aluno' else 'contratante' end;
    new.alvo_id := case when new.autor_id = c.perfil_id then c.contratante_id else c.perfil_id end;
    new.contexto := left('Combinado “' || coalesce(c.titulo, '') || '”', 200);

  elsif new.tipo <> 'denuncia' then
    raise exception 'O pedido de ajuda é feito dentro de um combinado' using errcode = 'P0001';

  elsif new.conversa_id is not null then
    select * into cv from public.conversas where id = new.conversa_id;
    if not found or new.autor_id not in (cv.contratante_id, cv.aluno_id) then
      raise exception 'Conversa não encontrada' using errcode = 'P0002';
    end if;
    select titulo into v_titulo from public.oportunidades where id = cv.oportunidade_id;
    new.origem := 'conversa';
    new.convite_id := null;
    new.oportunidade_id := cv.oportunidade_id;
    new.autor_lado := case when new.autor_id = cv.aluno_id then 'aluno' else 'contratante' end;
    new.alvo_id := case when new.autor_id = cv.aluno_id then cv.contratante_id else cv.aluno_id end;
    new.contexto := left('Conversa por mensagem' || coalesce(' sobre a vaga “' || v_titulo || '”', ''), 200);
    new.trecho_conversa := coalesce((
      select jsonb_agg(jsonb_build_object(
               'de', case when r.autor_id = cv.aluno_id then 'aluno' else 'contratante' end,
               'texto', r.texto, 'em', r.criada_em) order by r.criada_em, r.id)
        from (select * from public.mensagens m where m.conversa_id = cv.id
               order by m.criada_em desc, m.id desc limit 50) r), '[]'::jsonb);

  elsif new.convite_id is not null then
    select * into v from public.convites where id = new.convite_id;
    if not found or new.autor_id not in (v.perfil_id, v.contratante_id) then
      raise exception 'Convite não encontrado' using errcode = 'P0002';
    end if;
    select titulo into v_titulo from public.oportunidades where id = v.oportunidade_id;
    new.origem := 'convite';
    new.oportunidade_id := v.oportunidade_id;
    new.autor_lado := case when new.autor_id = v.perfil_id then 'aluno' else 'contratante' end;
    new.alvo_id := case when new.autor_id = v.perfil_id then v.contratante_id else v.perfil_id end;
    new.contexto := left('Convite para a vaga “' || coalesce(v_titulo, 'removida') || '”', 200);

  elsif new.oportunidade_id is not null then
    select * into o from public.oportunidades where id = new.oportunidade_id;
    if not found or o.status <> 'aprovada' or o.autor_id is null then
      raise exception 'Vaga não encontrada' using errcode = 'P0002';
    end if;
    if public.tipo_de(new.autor_id) is distinct from 'colaborador' then
      raise exception 'Só alunos denunciam quem publicou a vaga por aqui' using errcode = '42501';
    end if;
    new.origem := 'vaga';
    new.autor_lado := 'aluno';
    new.alvo_id := o.autor_id;
    new.contexto := left('Vaga “' || o.titulo || '” (' || o.empresa || ')', 200);

  else
    -- Perfil: o site manda o id do aluno em alvo_id.
    if public.tipo_de(new.autor_id) is distinct from 'contratante' or not public.pode_ver_contatos() then
      raise exception 'Só contratantes aprovados denunciam um aluno por aqui' using errcode = '42501';
    end if;
    select nome into v_nome from public.perfis where id = new.alvo_id and publicado;
    if not found then raise exception 'Portfólio não encontrado' using errcode = 'P0002'; end if;
    new.origem := 'perfil';
    new.autor_lado := 'contratante';
    new.contexto := left('Portfólio de ' || coalesce(v_nome, 'aluno'), 200);
  end if;

  if new.alvo_id is null or new.alvo_id = new.autor_id then
    raise exception 'Não deu para identificar quem está sendo denunciado' using errcode = 'P0001';
  end if;

  new.urgente := new.tipo = 'ajuda';
  new.status := 'aberta';
  new.criada_em := now();
  new.prazo_em := case when new.tipo = 'ajuda' then now() + interval '24 hours' else public.mais_dias_uteis(now(), 5) end;
  new.resumo_defesa := ''; new.defesa := ''; new.defesa_em := null;
  new.decisao := null; new.decisao_texto := ''; new.decidida_em := null; new.decidida_por := null;
  if new.tipo <> 'ajuda' then new.avisar_faculdade := false; new.pausou_combinado := false; end if;
  -- Provas só da pasta de quem denuncia.
  if exists (select 1 from unnest(new.provas) p where split_part(p, '/', 1) <> new.autor_id::text) then
    raise exception 'Prova inválida';
  end if;
  if (select count(*) from public.ocorrencias
      where autor_id = new.autor_id and criada_em > now() - interval '24 hours') >= 10 then
    raise exception 'Muitas ocorrencias seguidas';
  end if;
  -- A mesma pessoa não denuncia o mesmo alvo duas vezes enquanto a primeira está aberta.
  if new.tipo = 'denuncia' and exists (
      select 1 from public.ocorrencias x
       where x.autor_id = new.autor_id and x.alvo_id = new.alvo_id and x.tipo = 'denuncia'
         and x.status in ('aberta', 'em_analise', 'aguardando_defesa')) then
    raise exception 'Denuncia repetida';
  end if;
  if new.tipo = 'ajuda' and new.pausou_combinado and c.status = 'aceito' then
    update public.combinados set status = 'pausado', pausado_em = now() where id = c.id;
  end if;
  return new;
end;
$$;

-- E-mail para a equipe: agora também diz quando a denúncia veio de uma conversa (sem o relato).
create or replace function public.avisar_ocorrencia_por_email()
returns trigger
language plpgsql security definer set search_path = public, extensions, vault
as $$
declare
  v_chave text;
  v_destino text;
begin
  select decrypted_secret into v_chave from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  select decrypted_secret into v_destino from vault.decrypted_secrets where name = 'feedback_email_destino' limit 1;
  if coalesce(v_chave, '') = '' or coalesce(v_destino, '') = '' then return new; end if;
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_chave, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'Fólium <onboarding@resend.dev>',
      'to', jsonb_build_array(v_destino),
      'subject', case when new.tipo = 'ajuda' then 'URGENTE: pedido de ajuda no Fólium' else 'Nova denúncia no Fólium' end,
      'text',
        case
          when new.tipo = 'ajuda' then 'Um aluno apertou "Preciso de ajuda" em um combinado.'
          when new.origem = 'combinado' then 'Chegou uma denúncia ligada a um combinado.'
          when new.origem = 'conversa' then 'Chegou uma denúncia de uma conversa por mensagem (o trecho da conversa está no painel).'
          when new.origem = 'convite' then 'Chegou uma denúncia ligada a um convite (antes do combinado).'
          when new.origem = 'vaga' then 'Um aluno denunciou quem publicou uma vaga.'
          else 'Um contratante denunciou um aluno pelo portfólio.'
        end
        || E'\n\nCategoria: ' || new.categoria
        || E'\nResponder até: ' || to_char(new.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')
        || case when new.avisar_faculdade then E'\nO aluno pediu para avisar a faculdade.' else '' end
        || E'\n\nAbra o Painel da equipe > Segurança para ler o relato.'
    )
  );
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.avisar_ocorrencia_por_email() from public, anon, authenticated;

-- 6. LGPD --------------------------------------------------------------------------------------------

-- A cópia dos dados passa a incluir as conversas e quem a pessoa bloqueou.
-- (Mesma função de 20261130180000_pesquisa_satisfacao.sql, com 'conversas' e 'bloqueios' a mais.)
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

-- Retenção: além das tentativas de login (30 dias), conversa parada há 2 anos é apagada.
-- O trecho que foi junto com uma denúncia fica na denúncia (protege as duas partes).
create or replace function public.limpar_dados_antigos()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.tentativas_login where em < now() - interval '30 days';
  delete from public.conversas where ultima_em < now() - interval '2 years';
$$;
revoke all on function public.limpar_dados_antigos() from public, anon, authenticated;
