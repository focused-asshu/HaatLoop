-- Transactional queue for new notifications only. Never copy an address,
-- dispute narrative, delivery details or credentials into the queue.
create table private.order_email_outbox (
  event_id uuid primary key references public.order_events(id) on delete cascade,
  available_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 0 check (attempts between 0 and 5),
  sent_at timestamptz,
  leased boolean not null default false
);
alter table private.order_email_outbox enable row level security;
revoke all on private.order_email_outbox from public,anon,authenticated,service_role;
create index order_email_ready on private.order_email_outbox(available_at,event_id)
  where sent_at is null and attempts < 5;

create function private.enqueue_order_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Allow only fixed messages emitted by the order and dispute triggers.
  if new.message in (
    'Order requested. Awaiting stall confirmation.',
    'The stall confirmed the order.',
    'Ready for pickup.', 'Out for delivery.', 'Order completed.',
    'The stall declined the request.',
    'The stall did not confirm in 30 minutes. Reservation expired.',
    'The buyer cancelled the order.', 'The stall cancelled the order.',
    'Dispute opened. See the order for details.',
    'Dispute resolved. See the order for details.',
    'Dispute dismissed. See the order for details.'
  ) then
    insert into private.order_email_outbox(event_id) values(new.id);
  end if;
  return new;
end $$;
revoke all on function private.enqueue_order_email() from public,anon,authenticated,service_role;
create trigger enqueue_order_email after insert on public.order_events
  for each row execute function private.enqueue_order_email();

-- The server worker must not have general access to auth.users.
create function public.claim_order_emails()
returns table (id uuid,email text,order_id uuid,message text,vendor boolean,created_at timestamptz,attempts integer)
language plpgsql security definer set search_path='' as $$
begin
  return query
  with due as (
    select q.event_id,u.email::text as recipient,e.order_id,e.message,
           e.recipient_id=o.owner_id as is_vendor,e.created_at
    from private.order_email_outbox q
    join public.order_events e on e.id=q.event_id
    join public.orders o on o.id=e.order_id and e.recipient_id in (o.owner_id,o.buyer_id)
    join auth.users u on u.id=e.recipient_id
    where q.sent_at is null and q.attempts < 5 and q.available_at <= now()
      and e.created_at > now()-interval '1 hour'
      and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
      and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now())
    order by q.available_at,q.event_id limit 10 for update of q skip locked
  ), claimed as (
    update private.order_email_outbox q set leased=true,attempts=q.attempts+1,
      available_at=clock_timestamp()+interval '3 minutes'
    from due d where q.event_id=d.event_id
    returning q.event_id,q.attempts
  )
  select c.event_id,d.recipient,d.order_id,d.message,d.is_vendor,d.created_at,c.attempts
  from claimed c join due d on d.event_id=c.event_id order by d.created_at,c.event_id;
end $$;

create function public.finish_order_email(event_id uuid,attempt integer,delivered boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update private.order_email_outbox q
  set leased=false,sent_at=case when delivered then clock_timestamp() end,
      available_at=clock_timestamp()+interval '1 minute'*(1 << (q.attempts-1))
  where q.event_id=finish_order_email.event_id and q.leased and q.attempts=attempt
    and q.sent_at is null and delivered is not null;
  return found;
end $$;
revoke all on function public.claim_order_emails(), public.finish_order_email(uuid,integer,boolean)
 from public,anon,authenticated;
grant execute on function public.claim_order_emails(), public.finish_order_email(uuid,integer,boolean)
 to service_role;
