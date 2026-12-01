-- Fólium: redes sociais e experiências passam a ser "contato" (só aluno, contratante aprovado e equipe),
-- e a leitura de contatos ganha registro e limite. Parte 1 de 2: pode rodar já, não quebra o site atual.
-- Depois que o site novo estiver no ar, rode também 20261201200100_fecha_colunas_redes.sql.
--
-- Por quê: o contratante "em análise" via links (Instagram, LinkedIn...) e experiências, o que driblava
-- a regra de só ver contatos depois de aprovado. E qualquer aluno podia baixar os contatos de todos
-- sem deixar rastro.

-- 1. Registro das consultas de contatos (só a equipe lê).
create table if not exists public.contatos_consultas (
  id bigserial primary key,
  quem uuid not null,
  em timestamptz not null default now(),
  qtd integer not null
);
create index if not exists contatos_consultas_quem_em on public.contatos_consultas (quem, em desc);
alter table public.contatos_consultas enable row level security;
revoke all on public.contatos_consultas from anon, authenticated;
drop policy if exists "equipe le consultas de contatos" on public.contatos_consultas;
create policy "equipe le consultas de contatos" on public.contatos_consultas
  for select to authenticated using (public.eh_equipe());
grant select on public.contatos_consultas to authenticated;

-- 2. contatos_perfis: agora também devolve links e experiencias, com limite por chamada (200 ids)
--    e por hora (1000 contatos por pessoa). Só registra consultas de outras pessoas.
drop function if exists public.contatos_perfis(uuid[]);
create function public.contatos_perfis(p_ids uuid[])
returns table (id uuid, whatsapp text, email_contato text, curriculo_url text, certificados jsonb,
               links jsonb, experiencias jsonb)
language plpgsql volatile security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_qtd integer;
begin
  if v_uid is null then return; end if;
  if coalesce(array_length(p_ids, 1), 0) > 200 then
    raise exception 'Muitos portfólios de uma vez' using errcode = 'P0001';
  end if;
  if not (public.pode_ver_contatos()) then
    -- Contratante em análise: só os próprios dados (se houver), nada dos outros.
    return query
      select p.id, p.whatsapp, p.email_contato, p.curriculo_url, p.certificados, p.links, p.experiencias
        from public.perfis p where p.id = any(p_ids) and p.id = v_uid;
    return;
  end if;

  select count(*) into v_qtd from public.perfis p
   where p.id = any(p_ids) and p.id <> v_uid and (p.publicado or public.eh_equipe());
  if v_qtd > 0 and not public.eh_equipe() then
    if coalesce((select sum(c.qtd) from public.contatos_consultas c
                  where c.quem = v_uid and c.em > now() - interval '1 hour'), 0) + v_qtd > 1000 then
      raise exception 'Muitas consultas de contatos. Tente de novo mais tarde.' using errcode = 'P0001';
    end if;
    insert into public.contatos_consultas (quem, qtd) values (v_uid, v_qtd);
    delete from public.contatos_consultas where em < now() - interval '30 days';
  end if;

  return query
    select p.id, p.whatsapp, p.email_contato, p.curriculo_url, p.certificados, p.links, p.experiencias
      from public.perfis p
     where p.id = any(p_ids)
       and (p.id = v_uid or p.publicado or public.eh_equipe());
end;
$$;
revoke all on function public.contatos_perfis(uuid[]) from public, anon;
grant execute on function public.contatos_perfis(uuid[]) to authenticated;
