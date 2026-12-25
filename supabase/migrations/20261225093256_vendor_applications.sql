-- auth.users is the buyer identity. Only trusted reviewers can change status.
create table public.vendor_applications (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  stall_name text not null,
  market text not null,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  pickup boolean not null,
  delivery boolean not null,
  consent boolean not null check (consent),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  check (pickup or delivery),
  check (stall_name = btrim(stall_name) and char_length(stall_name) between 2 and 80),
  check (market = btrim(market) and char_length(market) between 2 and 80),
  check (city = btrim(city) and char_length(city) between 2 and 80),
  check (state = btrim(state) and char_length(state) between 2 and 80),
  check (concat(stall_name, market, city, state) !~ '[[:cntrl:]]')
);

alter table public.vendor_applications enable row level security;
revoke all on public.vendor_applications from public, anon, authenticated;
grant select on public.vendor_applications to authenticated;
grant insert (stall_name, market, city, state, pincode, phone, pickup, delivery, consent)
  on public.vendor_applications to authenticated;

create policy read_own_application on public.vendor_applications
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy submit_own_application on public.vendor_applications
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and status = 'pending'
    and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'is_anonymous', 'false') = 'false'
  );
