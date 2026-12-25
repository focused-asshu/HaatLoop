-- Only trusted database operators grant access, using verified auth.users UUIDs.
create schema if not exists private;
create table private.reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Preserve the reviewer UUID after a staff member loses access.
create table private.vendor_review_log (
  owner_id uuid primary key references public.vendor_applications(owner_id) on delete cascade,
  reviewer_id uuid not null check (reviewer_id <> owner_id),
  decision text not null check (decision in ('approved', 'rejected')),
  reviewed_at timestamptz not null default now()
);

alter table private.reviewers enable row level security;
alter table private.vendor_review_log enable row level security;
revoke all on private.reviewers, private.vendor_review_log from public, anon, authenticated;

create function public.is_reviewer() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.reviewers
    where user_id = auth.uid()
      and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'is_anonymous', 'false') = 'false'
  );
$$;

create function public.review_applications() returns setof public.vendor_applications
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    raise insufficient_privilege using message = 'Reviewer access required';
  end if;
  return query
    select a.* from public.vendor_applications a
    where a.owner_id <> auth.uid()
    order by (a.status = 'pending') desc, a.submitted_at, a.owner_id;
end;
$$;

create function public.decide_application(target_owner uuid, decision text) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    raise insufficient_privilege using message = 'Reviewer access required';
  end if;
  if decision is null or decision not in ('approved', 'rejected') then
    return false;
  end if;

  -- The pending predicate also protects a concurrent review of the same stall.
  update public.vendor_applications
     set status = decision
   where owner_id = target_owner and owner_id <> auth.uid() and status = 'pending';
  if not found then
    return false;
  end if;
  insert into private.vendor_review_log(owner_id, reviewer_id, decision)
    values (target_owner, auth.uid(), decision);
  return true;
end;
$$;

revoke all on function public.is_reviewer(), public.review_applications(),
  public.decide_application(uuid, text) from public, anon, authenticated;
grant execute on function public.is_reviewer(), public.review_applications(),
  public.decide_application(uuid, text) to authenticated;
