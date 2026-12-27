create table private.riders (
 id uuid primary key references auth.users(id),
 name text not null check(length(name) between 2 and 80),
 phone text not null check(phone ~ '^[6-9][0-9]{9}$'),
 city text not null check(length(city) between 2 and 80),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 available boolean not null default false,
 reviewed_by uuid references auth.users(id) check(reviewed_by<>id),
 reviewed_at timestamptz
);
alter table private.riders enable row level security;
revoke all on private.riders from public,anon,authenticated;
alter table public.orders add column rider_id uuid references private.riders(id),
 add column rider_name text,add column rider_status text check(rider_status in ('offered','accepted')),
 add column eta_at timestamptz;
create unique index one_active_assignment on public.orders(rider_id)
 where rider_id is not null and status in ('accepted','dispatched');
create function public.rider_profile() returns table(name text,phone text,city text,status text,available boolean)
language sql stable security definer set search_path='' as $$
 select name,phone,city,status,available from private.riders where id=private.gps_user()
$$;
create function public.apply_rider(rname text,rphone text,rcity text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if private.gps_user() is null then raise insufficient_privilege; end if;
 insert into private.riders(id,name,phone,city) values(private.gps_user(),trim(rname),trim(rphone),trim(rcity))
 on conflict(id) do update set name=excluded.name,phone=excluded.phone,city=excluded.city,status='pending',reviewed_by=null,reviewed_at=null
 where riders.status='rejected';
 if not found then raise exception 'Already applied'; end if;
end $$;
create function public.rider_availability(enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 update private.riders set available=enabled where id=private.gps_user() and status='approved';
 if not found then raise insufficient_privilege; end if;
end $$;
create function public.review_riders() returns table(id uuid,name text,phone text,city text,status text,available boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_reviewer() then raise insufficient_privilege; end if;
 return query select r.id,r.name,r.phone,r.city,r.status,r.available from private.riders r where r.status='pending' and r.id<>private.gps_user();
end $$;
create function public.review_rider(rid uuid,approve boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_reviewer() or approve is null or rid=private.gps_user() then raise insufficient_privilege; end if;
 update private.riders set status=case when approve then 'approved' else 'rejected' end,reviewed_by=private.gps_user(),reviewed_at=now()
 where id=rid and status='pending';
 if not found then raise exception 'Already reviewed'; end if;
end $$;

create function public.available_riders(oid uuid) returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
 select r.id,r.name from private.riders r join public.orders o on lower(o.city)=lower(r.city)
 where o.id=oid and o.owner_id=private.gps_user() and o.status='accepted' and o.method='delivery'
 and exists(select from public.vendor_applications a where a.owner_id=o.owner_id and a.status='approved')
 and r.status='approved' and r.available and r.id not in(o.owner_id,o.buyer_id)
 and not exists(select from public.orders x where x.rider_id=r.id and x.status in ('accepted','dispatched'))
 order by r.name,r.id
$$;
create function public.assign_rider(oid uuid,rid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare ord public.orders%rowtype; driver text;
begin
 select * into ord from public.orders o where o.id=oid and o.owner_id=private.gps_user() and o.status='accepted' and o.method='delivery'
 and exists(select from public.vendor_applications a where a.owner_id=o.owner_id and a.status='approved') for update;
 if not found then raise insufficient_privilege; end if;
 if rid is not null then
  if ord.rider_id is not null then raise exception 'Release existing assignment first'; end if;
  select r.name into driver from private.riders r where r.id=rid and r.status='approved' and r.available
   and lower(r.city)=lower(ord.city) and r.id not in(ord.buyer_id,ord.owner_id) for update;
  if not found then raise insufficient_privilege; end if;
  insert into public.order_events(order_id,recipient_id,message) values(oid,rid,'Delivery offered. Review it in your rider dashboard.');
 elsif ord.rider_id is not null then
  insert into public.order_events(order_id,recipient_id,message) values(oid,ord.rider_id,'Delivery assignment withdrawn.');
 end if;
 update public.orders set rider_id=rid,rider_name=driver,rider_status=case when rid is not null then 'offered' end where id=oid;
end $$;
create function public.rider_jobs() returns table(id uuid,stall_name text,market text,city text,slot timestamptz,address text,phone text,rider_status text,eta_at timestamptz,status text,total_paise bigint,payment_state text)
language sql stable security definer set search_path='' as $$
 select o.id,o.stall_name,o.market,o.city,o.slot,case when o.rider_status='accepted' then o.address end,
 case when o.rider_status='accepted' then o.phone end,o.rider_status,o.eta_at,o.status,o.total_paise,o.payment_state
 from public.orders o where o.rider_id=private.gps_user() and o.status in ('accepted','dispatched')
$$;
create function public.rider_action(oid uuid,decision text,minutes integer default null) returns void
language plpgsql security definer set search_path='' as $$
declare ord public.orders%rowtype;
begin
 select * into ord from public.orders where id=oid and rider_id=private.gps_user() for update;
 if not found then raise insufficient_privilege; end if;
 if decision='accept' and ord.status='accepted' and ord.rider_status='offered' then
  update public.orders set rider_status='accepted' where id=oid;
  insert into public.order_events(order_id,recipient_id,message) values(oid,ord.owner_id,'Rider accepted the delivery.'),(oid,ord.buyer_id,'Rider confirmed for your delivery.');
 elsif decision='decline' and ord.status='accepted' then
  update public.orders set rider_id=null,rider_status=null,rider_name=null where id=oid;
  insert into public.order_events(order_id,recipient_id,message) values(oid,ord.owner_id,'Rider declined. Choose another rider or deliver directly.');
 elsif ord.rider_status='accepted' and minutes between 1 and 180 and
  ((decision='dispatch' and ord.status='accepted') or (decision='eta' and ord.status='dispatched')) then
  update public.orders set status='dispatched',eta_at=clock_timestamp()+make_interval(mins=>minutes) where id=oid;
  if decision='eta' then
   insert into public.order_events(order_id,recipient_id,message) values(oid,ord.buyer_id,'Delivery estimate updated. Check My orders.');
  end if;
 elsif decision='complete' and ord.status='dispatched' and ord.rider_status='accepted' then
  update public.orders set status='completed',eta_at=null where id=oid;
 else raise exception 'Invalid delivery action'; end if;
end $$;
create function private.guard_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='cancelled' then
  insert into public.order_events(order_id,recipient_id,message) values(old.id,old.rider_id,'Assigned delivery cancelled.');
  new.rider_id=null; new.rider_name=null; new.rider_status=null;
 elsif new.status in ('dispatched','completed') and private.gps_user() is distinct from old.rider_id then
  raise insufficient_privilege;
 end if;
 return new;
end $$;
create trigger guard_assignment before update of status on public.orders for each row when(old.rider_id is not null)
 execute function private.guard_assignment();
revoke all on function private.guard_assignment() from public,anon,authenticated;
create or replace function public.report_delivery(oid uuid,lat float8,lng float8,metres float8)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.orders o where o.id=oid and coalesce(o.rider_id,o.owner_id)=private.gps_user()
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
create policy rider_updates on public.order_events for select to authenticated using(
 recipient_id=(select auth.uid()) and message in ('Delivery offered. Review it in your rider dashboard.','Delivery assignment withdrawn.','Assigned delivery cancelled.')
);
revoke all on function public.rider_profile(),public.apply_rider(text,text,text),public.rider_availability(boolean),
 public.review_riders(),public.review_rider(uuid,boolean),public.available_riders(uuid),public.assign_rider(uuid,uuid),
 public.rider_jobs(),public.rider_action(uuid,text,integer) from public,anon;
grant execute on function public.rider_profile(),public.apply_rider(text,text,text),public.rider_availability(boolean),
 public.review_riders(),public.review_rider(uuid,boolean),public.available_riders(uuid),public.assign_rider(uuid,uuid),
 public.rider_jobs(),public.rider_action(uuid,text,integer) to authenticated;
