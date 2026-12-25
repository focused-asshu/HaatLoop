create table public.vendor_profiles (
 owner_id uuid primary key default auth.uid() references public.vendor_applications(owner_id) on delete cascade,
 description text not null default '' check (char_length(description)<=400),
 hours text not null default '' check (char_length(hours)<=100),
 is_open boolean not null default false,
 pickup boolean not null default true,
 delivery boolean not null default false,
 check (pickup or delivery)
);
alter table public.vendor_profiles enable row level security;
revoke all on public.vendor_profiles from public, anon, authenticated;
grant select, insert(description,hours,is_open,pickup,delivery), update(description,hours,is_open,pickup,delivery) on public.vendor_profiles to authenticated;
create policy approved_profile on public.vendor_profiles for all to authenticated
 using (owner_id=(select owner_id from public.vendor_applications where owner_id=(select auth.uid()) and status='approved'
 and coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'));

alter table public.vendor_inventory
 add column category text not null default 'other' check(category in ('vegetables','fruit','herbs','other')),
 add column published boolean not null default false,
 add column photo text check (length(photo)<=100000 and photo ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$');
grant insert(category,published,photo),update(category,published,photo) on public.vendor_inventory to authenticated;
create index published_inventory on public.vendor_inventory(updated_at desc,id) where published and active and quantity>0;

-- Narrow read-only projection. Neither contact details nor account IDs leave this function.
create function private.marketplace_feed() returns table (
 id uuid,name text,unit text,quantity integer,price_paise integer,category text,photo text,
 stall_name text,market text,city text,state text,description text,hours text,pickup boolean,delivery boolean
) language sql stable security definer set search_path='' as $$
 select i.id,i.name,i.unit,i.quantity,i.price_paise,i.category,i.photo,
 a.stall_name,a.market,a.city,a.state,p.description,p.hours,p.pickup,p.delivery
 from public.vendor_inventory i
 join public.vendor_profiles p on p.owner_id=i.owner_id
 join public.vendor_applications a on a.owner_id=i.owner_id
 where a.status='approved' and p.is_open and i.published and i.active and i.quantity>0
 order by i.updated_at desc,i.id limit 30
$$;
revoke all on function private.marketplace_feed() from public;
grant execute on function private.marketplace_feed() to anon,authenticated;
create view public.marketplace_listings with (security_invoker=true) as select * from private.marketplace_feed();
revoke all on public.marketplace_listings from public,anon,authenticated;
grant select on public.marketplace_listings to anon,authenticated;
