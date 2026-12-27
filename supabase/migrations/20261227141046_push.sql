create table private.push_devices(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 endpoint text unique not null check(length(endpoint)<=2048 and endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]+[.](push[.]apple[.]com|notify[.]windows[.]com))/.+'),
 p256dh text not null check(p256dh ~ '^B[A-Za-z0-9_-]{86}$'),
 auth text not null check(auth ~ '^[-_A-Za-z0-9]{22}$')
);
create index devices_owner on private.push_devices(owner_id);
create table private.push_jobs(
 id uuid primary key default gen_random_uuid(),
 device uuid not null references private.push_devices(id) on delete cascade,
 attempts integer not null default 0,
 available_at timestamptz not null default clock_timestamp(),
 created_at timestamptz not null default clock_timestamp()
);
create index push_due on private.push_jobs(available_at);
create index push_device on private.push_jobs(device);
alter table private.push_devices enable row level security;
alter table private.push_jobs enable row level security;
revoke all on private.push_devices,private.push_jobs from public,anon,authenticated;
create function public.subscribe_push(url text,p256 text,auth_key text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.gps_user();
begin
 if uid is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,1));
 delete from private.push_devices where endpoint=url and (owner_id=uid or (p256dh=p256 and auth=auth_key));
 if (select count(*) from private.push_devices where owner_id=uid)>=8 then raise exception 'Device limit'; end if;
 insert into private.push_devices(owner_id,endpoint,p256dh,auth) values(uid,url,p256,auth_key);
end $$;
create function public.unsubscribe_push(url text) returns void language sql security definer set search_path='' as $$
 delete from private.push_devices where endpoint=url and owner_id=private.gps_user()
$$;
create function public.has_push(url text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.push_devices where endpoint=url and owner_id=private.gps_user())
$$;
create function private.queue_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.push_jobs(device) select id from private.push_devices where owner_id=new.recipient_id;
 return new;
end $$;
create trigger push_notification after insert on public.order_events for each row execute function private.queue_push();
revoke all on function private.queue_push(),public.subscribe_push(text,text,text),public.unsubscribe_push(text),public.has_push(text) from public,anon;
grant execute on function public.subscribe_push(text,text,text),public.unsubscribe_push(text),public.has_push(text) to authenticated;
create function private.push_token() returns text language plpgsql stable security definer set search_path='' as $$
begin
 if to_regclass('vault.decrypted_secrets') is null then return null; end if;
 return (select decrypted_secret from vault.decrypted_secrets where name='haatloop_push_worker');
end $$;
create function public.claim_push(worker text) returns table(id uuid,endpoint text,p256dh text,auth text)
language plpgsql security definer set search_path='' as $$
begin
 if worker is null or worker is distinct from private.push_token() then raise insufficient_privilege; end if;
 return query with due as (
 select j.id from private.push_jobs j where j.available_at<=now() and j.attempts<4 and j.created_at>now()-interval '15 minutes'
 order by j.available_at limit 20 for update skip locked
 ), leased as (
 update private.push_jobs j set available_at=now()+interval '90 seconds',attempts=j.attempts+1 from due where j.id=due.id returning j.id,j.device
 ) select l.id,d.endpoint,d.p256dh,d.auth from leased l join private.push_devices d on l.device=d.id;
end $$;
create function public.finish_push(worker text,job uuid,result text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if worker is null or worker is distinct from private.push_token() then raise insufficient_privilege; end if;
 if result='gone' then delete from private.push_devices where id=(select device from private.push_jobs where id=job);
 elsif result='sent' then delete from private.push_jobs where id=job;
 end if;
end $$;
create function private.push_tick(probe boolean default false) returns bigint language plpgsql security definer set search_path='' as $$
declare token text;
begin
 delete from private.push_jobs where created_at<=now()-interval '15 minutes' or (attempts>=4 and available_at<=now());
 if not probe and not exists(select from private.push_jobs where available_at<=now()) then return null; end if;
 token:=private.push_token();
 if token is null then return null; end if;
 return net.http_post(url:='https://haatloop.vercel.app/api/push',headers:=jsonb_build_object('Authorization','Bearer '||token),body:='{}'::jsonb,timeout_milliseconds:=20000);
end $$;
revoke all on function private.push_token(),private.push_tick(boolean),public.claim_push(text),public.finish_push(text,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_push(text),public.finish_push(text,uuid,text) to anon;
do $$ begin
 if exists(select from pg_extension where extname='pg_cron') then
  perform cron.schedule('haatloop-push','* * * * *','select private.push_tick()');
 end if;
end $$;
