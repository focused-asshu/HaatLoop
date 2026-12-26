-- Run with the preceding order migration installed. Stock stays reserved up
-- to preparation or dispatch, so cancellation can safely restore each item.
alter table public.orders drop constraint orders_status_check,
 add constraint orders_status_check check(status in
 ('pending','accepted','ready','dispatched','completed','cancelled','rejected','expired'));
create index pending_expiry on public.orders(created_at,id) where status='pending';

-- Refuse a lossy upgrade if an old accepted order no longer has matching stock.
do $$
declare line record;
begin
 for line in select o.owner_id,l.* from public.orders o,
   lateral jsonb_to_recordset(o.items) l(id uuid,name text,unit text,quantity integer)
   where o.status='accepted' order by l.id loop
   update public.vendor_inventory set held_quantity=held_quantity+line.quantity
   where id=line.id and owner_id=line.owner_id and name=line.name and unit=line.unit;
   if not found then raise exception 'Reconcile accepted orders before upgrade'; end if;
 end loop;
end $$;

create table public.order_events (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id),
 recipient_id uuid not null references auth.users(id),
 message text not null,
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz
);
create index events_inbox on public.order_events(recipient_id,created_at desc);
create index events_order on public.order_events(order_id);
create table public.disputes (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id),
 opened_by uuid not null references auth.users(id),
 reason text not null check(char_length(reason) between 10 and 500),
 status text not null default 'open' check(status in ('open','resolved','dismissed')),
 resolution text check(char_length(resolution) between 10 and 500),
 created_at timestamptz not null default clock_timestamp(),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 unique(order_id,opened_by)
);
create index disputes_queue on public.disputes(status,created_at);
create index disputes_opener on public.disputes(opened_by);
create index disputes_reviewer on public.disputes(reviewed_by);
alter table public.order_events enable row level security;
alter table public.disputes enable row level security;
revoke all on public.order_events,public.disputes from public,anon,authenticated;
grant select on public.order_events,public.disputes to authenticated;
create policy event_recipient on public.order_events for select to authenticated using (
 recipient_id=(select auth.uid()) and exists(select 1 from public.orders o where o.id=order_id)
);
create policy dispute_participant on public.disputes for select to authenticated using (
 (select public.is_reviewer()) or exists(select 1 from public.orders o where o.id=order_id)
);

-- The trigger executes inside the same transaction as the locked state change.
create function private.on_order_event() returns trigger language plpgsql security definer set search_path='' as $$
declare line record; description text;
begin
 if tg_op='UPDATE' then
   if new.status=old.status then return new; end if;
   if old.status in ('pending','accepted') and new.status not in ('pending','accepted') then
     for line in select * from jsonb_to_recordset(new.items) as l(id uuid,quantity integer) order by l.id loop
       update public.vendor_inventory i set held_quantity=i.held_quantity-line.quantity,
         quantity=i.quantity+case when new.status in ('cancelled','rejected','expired') then line.quantity else 0 end
       where i.id=line.id and i.owner_id=new.owner_id;
       if not found then raise exception 'Missing reserved stock'; end if;
     end loop;
   end if;
 end if;
 description := case new.status
   when 'pending' then 'Order requested. Awaiting stall confirmation.'
   when 'accepted' then 'The stall confirmed the order.'
   when 'ready' then 'Ready for pickup.'
   when 'dispatched' then 'Out for delivery.'
   when 'completed' then 'Order completed.'
   when 'rejected' then 'The stall declined the request.'
   when 'expired' then 'The stall did not confirm in 30 minutes. Reservation expired.'
   when 'cancelled' then case when auth.uid()=new.buyer_id then 'The buyer cancelled the order.' else 'The stall cancelled the order.' end
 end;
 insert into public.order_events(order_id,recipient_id,message)
 values (new.id,new.buyer_id,description),(new.id,new.owner_id,description);
 return new;
end $$;
create trigger order_event after insert or update of status on public.orders
 for each row execute function private.on_order_event();

create function private.on_dispute_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.order_events(order_id,recipient_id,message)
 select o.id,recipient,'Dispute '||case new.status when 'open' then 'opened' else new.status end||'. See the order for details.'
 from public.orders o cross join lateral unnest(array[o.buyer_id,o.owner_id]) recipient where o.id=new.order_id;
 return new;
end $$;
create trigger dispute_event after insert or update of status on public.disputes
 for each row execute function private.on_dispute_event();
revoke all on function private.on_order_event(),private.on_dispute_event() from public,anon,authenticated;

create function public.expire_orders() returns integer language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 -- Concurrent visitors should not queue behind another sweep.
 if not pg_try_advisory_xact_lock(hashtextextended('haatloop:expiry',0)) then return 0; end if;
 with due as (
   select id from public.orders where status='pending' and created_at<=now()-interval '30 minutes'
   order by created_at,id limit 200 for update skip locked
 )
 update public.orders o set status='expired' from due where o.id=due.id and o.status='pending';
 get diagnostics changed=row_count;
 return changed;
end $$;

create or replace function public.change_order(order_id uuid,next_status text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); current_order public.orders%rowtype;
begin
 if actor is null or coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')<>'false' then
   raise insufficient_privilege;
 end if;
 select o.* into current_order from public.orders o
 where o.id=order_id and (o.buyer_id=actor or (o.owner_id=actor and exists (
   select from public.vendor_applications a where a.owner_id=actor and a.status='approved'
 ))) for update;
 if not found or next_status is null or
   (current_order.status='pending' and current_order.created_at<=clock_timestamp()-interval '30 minutes') or not (
   (actor=current_order.buyer_id and current_order.status in ('pending','accepted') and next_status='cancelled')
   or (actor=current_order.owner_id and (
     (current_order.status='pending' and next_status in ('accepted','rejected'))
     or (current_order.status='accepted' and next_status in ('cancelled',case when current_order.method='pickup' then 'ready' else 'dispatched' end))
     or (current_order.status in ('ready','dispatched') and next_status='completed')
   ))
 ) then raise exception 'Order transition unavailable'; end if;
 update public.orders set status=next_status where id=order_id;
end $$;

create function public.mark_notifications_read() returns void language sql security definer set search_path='' as $$
 update public.order_events set read_at=clock_timestamp() where recipient_id=auth.uid() and read_at is null
   and coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false';
$$;

create function public.open_dispute(order_id uuid,reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ticket uuid;
begin
 if actor is null or coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')<>'false'
   or not exists (select 1 from public.orders o where o.id=open_dispute.order_id
     and (o.buyer_id=actor or (o.owner_id=actor and exists(
       select from public.vendor_applications a where a.owner_id=actor and a.status='approved'
     )))) then raise insufficient_privilege; end if;
 insert into public.disputes(order_id,opened_by,reason)
 values(order_id,actor,regexp_replace(reason,'^\s+|\s+$','','g')) returning id into ticket;
 return ticket;
end $$;

create function public.resolve_dispute(dispute_id uuid,decision text,note text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_reviewer() or decision is null or decision not in ('resolved','dismissed') or note is null
 then raise insufficient_privilege; end if;
 update public.disputes d set status=decision,resolution=regexp_replace(note,'^\s+|\s+$','','g'),
   reviewed_by=auth.uid(),reviewed_at=clock_timestamp()
 from public.orders o where d.id=dispute_id and o.id=d.order_id and d.status='open'
 and auth.uid() not in (o.buyer_id,o.owner_id);
 if not found then raise insufficient_privilege; end if;
end $$;

create function public.order_metrics() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_reviewer() then raise insufficient_privilege; end if;
 return (select jsonb_build_object(
   'pending',count(*) filter(where status='pending'),
   'active',count(*) filter(where status in ('accepted','ready','dispatched')),
   'completed',count(*) filter(where status='completed'),
   'expired',count(*) filter(where status='expired'),
   'open_disputes',(select count(*) from public.disputes where status='open')
 ) from public.orders);
end $$;
revoke all on function public.expire_orders(),public.mark_notifications_read(),public.open_dispute(uuid,text),
 public.resolve_dispute(uuid,text,text),public.order_metrics() from public,anon,authenticated;
-- Only the database scheduler runs the sweep.
grant execute on function public.mark_notifications_read(),public.open_dispute(uuid,text),
 public.resolve_dispute(uuid,text,text),public.order_metrics() to authenticated;
