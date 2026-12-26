-- Run once as project owner after deploying order-emails. Replace the URL for other projects.
create extension if not exists pg_net;
create extension if not exists pg_cron;
create table private.mail_ticks(digest text primary key,expires_at timestamptz not null);
alter table private.mail_ticks enable row level security;
revoke all on private.mail_ticks from public,anon,authenticated,service_role;
create function public.consume_mail_tick(tick text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 delete from private.mail_ticks where digest=encode(sha256(convert_to(tick,'UTF8')),'hex') and expires_at>clock_timestamp();
 return found;
end $$;
revoke all on function public.consume_mail_tick(text) from public,anon,authenticated;
grant execute on function public.consume_mail_tick(text) to service_role;
create function private.send_mail_tick(force_check boolean default false) returns bigint
language plpgsql security invoker set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 delete from private.mail_ticks where expires_at<=now();
 if not force_check and not exists(select 1 from private.order_email_outbox q join public.order_events e on e.id=q.event_id
 where q.available_at<=now() and q.sent_at is null and q.attempts<5 and e.created_at>now()-interval '1 hour') then return null; end if;
 insert into private.mail_ticks values(encode(sha256(convert_to(token,'UTF8')),'hex'),now()+interval '45 seconds');
 return net.http_post(url:='https://ugmzlfrcocgxzyhilnos.supabase.co/functions/v1/order-emails',
 headers:=jsonb_build_object('Content-Type','application/json','x-worker-token',token),body:='{}'::jsonb,timeout_milliseconds:=100000);
end $$;
revoke all on function private.send_mail_tick(boolean) from public,anon,authenticated,service_role;
select cron.schedule('haatloop-order-emails','* * * * *','select private.send_mail_tick()');
