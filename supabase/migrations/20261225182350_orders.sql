-- Stable public grouping key separate from the vendor's auth identity.
alter table public.vendor_profiles add column stall_id uuid not null default gen_random_uuid() unique;
create function private.stall_listings() returns table (
 id uuid,name text,unit text,quantity integer,price_paise integer,category text,photo text,
 stall_name text,market text,city text,state text,description text,hours text,pickup boolean,delivery boolean,stall_id uuid
) language sql stable security definer set search_path='' as $$
 select f.*,p.stall_id from private.marketplace_feed() f
 join public.vendor_inventory i on i.id=f.id
 join public.vendor_profiles p on p.owner_id=i.owner_id
 order by i.updated_at desc,i.id
$$;
revoke all on function private.stall_listings() from public;
grant execute on function private.stall_listings() to anon,authenticated;
create or replace view public.marketplace_listings with (security_invoker=true) as select * from private.stall_listings();

-- Quantity remains the available amount. Preserve room for pending returns.
alter table public.vendor_inventory add column held_quantity integer not null default 0
 check (held_quantity >= 0 and quantity + held_quantity <= 9999);
create function private.guard_held_stock() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.held_quantity > 0 and (tg_op='DELETE' or old.name<>new.name or old.unit<>new.unit) then
   raise exception 'Pending reservations must be resolved first';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function private.guard_held_stock() from public,anon,authenticated;
create trigger guard_held_stock before delete or update of name,unit on public.vendor_inventory
 for each row execute function private.guard_held_stock();

create table public.orders (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 buyer_id uuid not null references auth.users(id),
 owner_id uuid not null references public.vendor_applications(owner_id),
 stall_name text not null, market text not null, city text not null,
 items jsonb not null,
 method text not null check (method in ('pickup','delivery')),
 slot timestamptz not null,
 phone text not null check(phone ~ '^[6-9][0-9]{9}$'),
 address text not null,
 status text not null default 'pending' check(status in ('pending','accepted','ready','dispatched','completed','cancelled','rejected')),
 created_at timestamptz not null default now(),
 total_paise bigint not null check(total_paise>0),
 unique(buyer_id,request_id),
 check(owner_id<>buyer_id),
 check((method='pickup' and address='') or (method='delivery' and length(address) between 10 and 300))
);
create index orders_by_vendor on public.orders(owner_id,created_at desc);
create index orders_by_buyer on public.orders(buyer_id,created_at desc);
alter table public.orders enable row level security;
revoke all on public.orders from public,anon,authenticated;
grant select on public.orders to authenticated;
create policy participant_read on public.orders for select to authenticated using (
 coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'
 and (buyer_id=(select auth.uid()) or owner_id=(
   select a.owner_id from public.vendor_applications a where a.owner_id=(select auth.uid()) and a.status='approved'
 ))
);

create function public.place_order(items jsonb,method text,slot timestamptz,phone text,address text,request_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 result uuid;
 vendor uuid;
 line record;
 stock record;
 stall record;
 snapshot jsonb := '[]'::jsonb;
 total bigint := 0;
begin
 if actor is null or coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')<>'false' then
   raise insufficient_privilege;
 end if;
 if request_id is null then raise exception 'Missing request ID'; end if;
 -- Serialize retries before checking inventory (including the last unit).
 perform pg_advisory_xact_lock(hashtextextended(actor::text || request_id::text,0));
 select o.id into result from public.orders o where o.buyer_id=actor and o.request_id=place_order.request_id;
 if found then return result; end if;

 if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 30
    or slot is null or slot not between now()+interval '1 hour' and now()+interval '168 hours'
    or method is null or method not in ('pickup','delivery')
    or phone is null or phone !~ '^[6-9][0-9]{9}$'
    or (method='delivery' and (address is null or length(btrim(address)) not between 10 and 300))
    or (method='pickup' and coalesce(address,'')<>'') then
   raise exception 'Invalid checkout';
 end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(items) x)<>jsonb_array_length(items) then
   raise exception 'Invalid basket';
 end if;

 -- Always lock rows in UUID order, even for differently ordered baskets.
 for line in select * from jsonb_to_recordset(items) as l(id uuid,quantity integer,price_paise integer) order by l.id loop
   select i.owner_id,i.name,i.unit,i.quantity,i.price_paise into stock
   from public.vendor_inventory i where i.id=line.id and i.active and i.published for update;
   if not found or stock.owner_id=actor or line.quantity is null or line.quantity not between 1 and stock.quantity
      or line.price_paise is distinct from stock.price_paise or vendor<>stock.owner_id then
     raise exception 'Basket unavailable';
   end if;
   vendor := stock.owner_id;
   snapshot := snapshot || jsonb_build_object('id',line.id,'name',stock.name,'unit',stock.unit,
     'quantity',line.quantity,'price_paise',stock.price_paise);
   total := total + line.quantity::bigint * stock.price_paise;
   update public.vendor_inventory i set quantity=i.quantity-line.quantity,
     held_quantity=i.held_quantity+line.quantity where i.id=line.id;
 end loop;
 select a.stall_name,a.market,a.city into stall from public.vendor_applications a
 join public.vendor_profiles p on p.owner_id=a.owner_id
 where a.owner_id=vendor and a.status='approved' and p.is_open
   and case when method='pickup' then p.pickup else p.delivery end for share of a,p;
 if not found then raise exception 'Stall unavailable'; end if;
 insert into public.orders(request_id,buyer_id,owner_id,stall_name,market,city,items,method,slot,phone,address,total_paise)
 values(request_id,actor,vendor,stall.stall_name,stall.market,stall.city,snapshot,method,slot,phone,coalesce(btrim(address),''),total)
 returning id into result;
 return result;
end $$;

create function public.change_order(order_id uuid,next_status text)
returns void language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 current_order public.orders%rowtype;
 line record;
begin
 if actor is null or coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')<>'false' then
   raise insufficient_privilege;
 end if;
 select o.* into current_order from public.orders o
 where o.id=order_id and (o.buyer_id=actor or (o.owner_id=actor and exists (
   select from public.vendor_applications a where a.owner_id=actor and a.status='approved'
 ))) for update;
 if not found or next_status is null or not (
   (actor=current_order.buyer_id and current_order.status='pending' and next_status='cancelled')
   or (actor=current_order.owner_id and (
     (current_order.status='pending' and next_status in ('accepted','rejected'))
     or (current_order.status='accepted' and next_status=case when current_order.method='pickup' then 'ready' else 'dispatched' end)
     or (current_order.status in ('ready','dispatched') and next_status='completed')
   ))
 ) then raise exception 'Order transition unavailable'; end if;
 if current_order.status='pending' then
   for line in select * from jsonb_to_recordset(current_order.items) l(id uuid,quantity integer) order by l.id loop
     update public.vendor_inventory i set held_quantity=i.held_quantity-line.quantity,
       quantity=i.quantity+case when next_status='accepted' then 0 else line.quantity end
     where i.id=line.id and i.owner_id=current_order.owner_id;
     if not found then raise exception 'Missing inventory'; end if;
   end loop;
 end if;
 update public.orders set status=next_status where id=order_id;
end $$;
revoke all on function public.place_order(jsonb,text,timestamptz,text,text,uuid),public.change_order(uuid,text) from public,anon;
grant execute on function public.place_order(jsonb,text,timestamptz,text,text,uuid),public.change_order(uuid,text) to authenticated;
