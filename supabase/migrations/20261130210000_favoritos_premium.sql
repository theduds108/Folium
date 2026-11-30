-- Favoritos de talentos (contratante Premium) — 30/11/2026
-- Usa a tabela public.salvos (criada em 20261102220000). Aqui a regra de acesso fica toda no banco:
--   * só o dono vê a própria lista, e só com o Premium em vigor (Premium vencido = lista fechada);
--   * só contratante Premium adiciona ou anota; qualquer dono pode tirar um favorito;
--   * a anotação (nota) é a única coluna que dá para editar depois;
--   * limite de 500 favoritos por conta.
-- Pode rodar de novo sem problema.

alter table public.salvos enable row level security;

-- Ver: só o dono, e só enquanto for contratante Premium.
drop policy if exists "contratante ve os proprios salvos" on public.salvos;
create policy "contratante ve os proprios salvos" on public.salvos
  for select to authenticated using (
    contratante_id = auth.uid()
    and public.tipo_de(auth.uid()) = 'contratante'
    and public.plano_de(auth.uid()) = 'premium'
  );

-- Adicionar: só contratante Premium, na própria lista.
drop policy if exists "contratante premium salva talentos" on public.salvos;
create policy "contratante premium salva talentos" on public.salvos
  for insert to authenticated with check (
    contratante_id = auth.uid()
    and public.tipo_de(auth.uid()) = 'contratante'
    and public.plano_de(auth.uid()) = 'premium'
  );

-- Anotar: mesma regra; só a coluna nota pode mudar (ver grants abaixo).
drop policy if exists "contratante premium anota favoritos" on public.salvos;
create policy "contratante premium anota favoritos" on public.salvos
  for update to authenticated
  using (
    contratante_id = auth.uid()
    and public.tipo_de(auth.uid()) = 'contratante'
    and public.plano_de(auth.uid()) = 'premium'
  )
  with check (
    contratante_id = auth.uid()
    and public.tipo_de(auth.uid()) = 'contratante'
    and public.plano_de(auth.uid()) = 'premium'
  );

-- Tirar: o dono sempre pode, mesmo depois que o Premium vencer.
drop policy if exists "contratante tira dos salvos" on public.salvos;
create policy "contratante tira dos salvos" on public.salvos
  for delete to authenticated using (contratante_id = auth.uid());

-- Nada para visitante sem login; usuário logado só mexe no que as políticas deixam.
revoke all on public.salvos from anon;
revoke update on public.salvos from authenticated;
grant select, insert, delete on public.salvos to authenticated;
grant update (nota) on public.salvos to authenticated;

-- Limite de 500 favoritos por contratante.
create or replace function public.limitar_favoritos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.salvos s where s.contratante_id = new.contratante_id) >= 500 then
    raise exception 'Limite de favoritos atingido (500). Tire alguns da lista para favoritar outros.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists limitar_favoritos on public.salvos;
create trigger limitar_favoritos before insert on public.salvos
  for each row execute function public.limitar_favoritos();
