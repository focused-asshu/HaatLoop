-- Private stock records only. Active items are not public marketplace listings.
create table public.vendor_inventory (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references public.vendor_applications(owner_id) on delete cascade,
  name text not null check (
    char_length(name) between 2 and 60
    and name !~ '^[[:space:]]|[[:space:]]$|[[:cntrl:]]'
  ),
  unit text not null check (unit in ('kg', 'piece', 'bunch')),
  quantity integer not null check (quantity between 0 and 9999),
  price_paise integer not null check (price_paise between 1 and 9999999),
  active boolean not null default true,
  updated_at timestamptz not null default clock_timestamp(),
  version integer not null default 1
);
create index vendor_inventory_owner_updated_idx
  on public.vendor_inventory (owner_id, updated_at desc, id);

alter table public.vendor_inventory enable row level security;
revoke all on public.vendor_inventory from public, anon, authenticated;
grant select, delete on public.vendor_inventory to authenticated;
grant insert (name, unit, quantity, price_paise, active),
      update (name, unit, quantity, price_paise, active)
  on public.vendor_inventory to authenticated;

-- The approved identity is checked on every statement, even with an older JWT.
create policy manage_own_inventory on public.vendor_inventory
  for all to authenticated
  using (owner_id = (
    select owner_id from public.vendor_applications
    where owner_id = (select auth.uid()) and status = 'approved'
      and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'is_anonymous', 'false') = 'false'
  ))
  with check (owner_id = (
    select owner_id from public.vendor_applications
    where owner_id = (select auth.uid()) and status = 'approved'
      and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'is_anonymous', 'false') = 'false'
  ));

create function private.stamp_inventory_update() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  new.version := old.version + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function private.stamp_inventory_update() from public, anon, authenticated;
create trigger stamp_inventory_update before update on public.vendor_inventory
  for each row execute function private.stamp_inventory_update();
