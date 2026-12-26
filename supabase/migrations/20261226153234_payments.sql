alter table public.orders
 add column payment_state text not null default 'offline'
 check(payment_state in ('offline','processing','paid')),
 add column payment_link_id text unique,
 add constraint payment_handoff check (
   payment_state='offline' or
   (payment_state='processing' and status in ('ready','dispatched')) or
   (payment_state='paid' and payment_link_id is not null and status in ('ready','dispatched','completed'))
 );
grant select on public.orders to service_role;
grant update(payment_state,payment_link_id) on public.orders to service_role;
