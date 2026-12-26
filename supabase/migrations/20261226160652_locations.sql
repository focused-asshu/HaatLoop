-- Public stall pins are never derived from delivery positions.
create table private.stall_pins (
 owner_id uuid primary key references public.vendor_applications(owner_id) on delete cascade,
 latitude float8 not null check(latitude between -90 and 90),
 longitude float8 not null check(longitude between -180 and 180)
);
create table private.delivery_positions (
 order_id uuid primary key references public.orders(id) on delete cascade,
 latitude float8 not null check(latitude between -90 and 90),
 longitude float8 not null check(longitude between -180 and 180),
 accuracy float8 not null check(accuracy between 0 and 1000),
 updated_at timestamptz not null default clock_timestamp()
);
revoke all on private.stall_pins,private.delivery_positions from public,anon,authenticated;
alter table private.stall_pins enable row level security;
alter table private.delivery_positions enable row level security;

create function private.gps_user() returns uuid language sql stable set search_path='' as $$
 select auth.uid() where coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false'
$$;
revoke all on function private.gps_user() from public,anon,authenticated;
create function public.set_stall_location(lat float8,lng float8) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.gps_user();
begin
 if not exists(select from public.vendor_applications where owner_id=uid and status='approved') then
  raise insufficient_privilege;
 end if;
 if lat is null and lng is null then
  delete from private.stall_pins where owner_id=uid;
 else
  insert into private.stall_pins values(uid,lat,lng)
  on conflict(owner_id) do update set latitude=excluded.latitude,longitude=excluded.longitude;
 end if;
end $$;
create function public.get_stall_location() returns table(latitude float8,longitude float8)
language sql stable security definer set search_path='' as $$
 select s.latitude,s.longitude from private.stall_pins s where s.owner_id=private.gps_user()
$$;
create function private.located_listings() returns table (
 id uuid,name text,unit text,quantity integer,price_paise integer,category text,photo text,
 stall_name text,market text,city text,state text,description text,hours text,pickup boolean,delivery boolean,stall_id uuid,
 latitude float8,longitude float8
) language sql stable security definer set search_path='' as $$
 select f.*,s.latitude,s.longitude from private.stall_listings() f
 join public.vendor_inventory i on i.id=f.id
 left join private.stall_pins s on s.owner_id=i.owner_id
 order by i.updated_at desc,i.id
$$;
revoke all on function private.located_listings() from public;
grant execute on function private.located_listings() to anon,authenticated;
create or replace view public.marketplace_listings with (security_invoker=true) as select * from private.located_listings();

create function public.report_delivery(oid uuid,lat float8,lng float8,metres float8)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.orders o where o.id=oid and o.owner_id=private.gps_user()
 and o.method='delivery' and o.status='dispatched' for update;
 if not found then raise insufficient_privilege; end if;
 if lat is null and lng is null and metres is null then
  delete from private.delivery_positions where order_id=oid;
 else
  insert into private.delivery_positions values(oid,lat,lng,metres,clock_timestamp())
  on conflict(order_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,
  accuracy=excluded.accuracy,updated_at=excluded.updated_at;
 end if;
end $$;
create function public.locate_delivery(oid uuid)
returns table(latitude float8,longitude float8,accuracy float8,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.latitude,p.longitude,p.accuracy,p.updated_at from private.delivery_positions p
 join public.orders o on o.id=p.order_id where o.id=oid and o.buyer_id=private.gps_user()
 and o.method='delivery' and o.status='dispatched' and p.updated_at>now()-interval '60 seconds'
$$;
revoke all on function public.report_delivery(uuid,float8,float8,float8),public.locate_delivery(uuid),
 public.set_stall_location(float8,float8),public.get_stall_location() from public,anon;
grant execute on function public.report_delivery(uuid,float8,float8,float8),public.locate_delivery(uuid),
 public.set_stall_location(float8,float8),public.get_stall_location() to authenticated;
create function private.end_tracking() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from private.delivery_positions where order_id=new.id;
 return new;
end $$;
revoke all on function private.end_tracking() from public,anon,authenticated;
create trigger end_tracking after update of status on public.orders for each row
 when (old.status='dispatched' and new.status<>'dispatched') execute function private.end_tracking();
create function private.clear_stall_pin() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from private.stall_pins where owner_id=new.owner_id;
 return new;
end $$;
revoke all on function private.clear_stall_pin() from public,anon,authenticated;
create trigger clear_stall_pin after update on public.vendor_applications for each row
 when (new.status<>'approved' or (old.market,old.city,old.state,old.pincode)
 is distinct from (new.market,new.city,new.state,new.pincode)) execute function private.clear_stall_pin();
do $$
begin
 if exists(select from pg_extension where extname='pg_cron') then
  perform cron.schedule('haatloop-clear-gps','* * * * *',
  'delete from private.delivery_positions where updated_at<=now()-interval ''60 seconds''');
 end if;
end $$;
