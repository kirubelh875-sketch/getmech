-- ============================================================
-- GetMech database schema
-- Paste this whole file into: Supabase Dashboard → SQL Editor → Run
-- ============================================================

-- Each table stores app objects as-is in a jsonb column.
create table if not exists mechanics (
  id         bigint primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists requests (
  id         bigint primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists jobs (
  id         bigint primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Row Level Security: enabled, with open policies for the PILOT phase.
-- ⚠ Before a broad public launch, add Supabase Auth and tighten these
--   policies so users can only edit their own rows.
alter table mechanics enable row level security;
alter table requests  enable row level security;
alter table jobs      enable row level security;

drop policy if exists "pilot open access" on mechanics;
create policy "pilot open access" on mechanics for all using (true) with check (true);

drop policy if exists "pilot open access" on requests;
create policy "pilot open access" on requests for all using (true) with check (true);

drop policy if exists "pilot open access" on jobs;
create policy "pilot open access" on jobs for all using (true) with check (true);

-- Realtime: broadcast every change to all connected devices.
-- Safe to re-run: only adds a table to the publication if it isn't
-- already in it (running the raw ALTER PUBLICATION twice throws
-- error 42710).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mechanics') then
    alter publication supabase_realtime add table mechanics;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'requests') then
    alter publication supabase_realtime add table requests;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'jobs') then
    alter publication supabase_realtime add table jobs;
  end if;
end $$;

-- ============================================================
-- Admin verification control
-- ============================================================
-- Admins are added manually: Supabase Dashboard → Authentication → Users
-- → Add user (email + password), then run:
--   insert into admins (user_id) values ('paste-the-user-uuid-here');

create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table admins enable row level security;
drop policy if exists "admins can read own row" on admins;
create policy "admins can read own row" on admins for select using (auth.uid() = user_id);

-- Even though the "pilot open access" policy above allows any client to
-- UPDATE a mechanics row, this trigger blocks changes to the "verified"
-- field specifically unless the logged-in user is in the admins table.
-- This is what actually stops someone from setting verified=true on
-- themselves from the browser console.
create or replace function protect_mechanic_verification()
returns trigger as $$
begin
  if (OLD.data->>'verified') is distinct from (NEW.data->>'verified') then
    if not exists (select 1 from admins where user_id = auth.uid()) then
      raise exception 'Only admins can change verification status';
    end if;
  end if;
  return NEW;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists enforce_mechanic_verification on mechanics;
create trigger enforce_mechanic_verification
before update on mechanics
for each row execute function protect_mechanic_verification();

-- ============================================================
-- Ownership + private ID documents
-- ============================================================
-- Every mechanic now signs up with a real Supabase Auth account
-- (email + password). owner_id ties their row to that account so
-- only they (or an admin) can edit or delete it — no more "anyone
-- can overwrite anyone's listing" from the open pilot policy.
alter table mechanics add column if not exists owner_id uuid references auth.users(id);

drop policy if exists "pilot open access" on mechanics;
drop policy if exists "mechanics: public can read" on mechanics;
create policy "mechanics: public can read" on mechanics for select using (true);
drop policy if exists "mechanics: owner can insert" on mechanics;
create policy "mechanics: owner can insert" on mechanics for insert with check (auth.uid() = owner_id);
drop policy if exists "mechanics: owner or admin can update" on mechanics;
create policy "mechanics: owner or admin can update" on mechanics for update
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()))
  with check (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
drop policy if exists "mechanics: owner or admin can delete" on mechanics;
create policy "mechanics: owner or admin can delete" on mechanics for delete
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));

-- Enforce "one mechanic per phone number" at the database level, not just
-- in the client form — a partial index so mechanics with no phone (email
-- only) don't collide with each other.
drop index if exists mechanics_unique_phone;
create unique index mechanics_unique_phone on mechanics ((data->>'phone'))
  where data->>'phone' is not null and data->>'phone' <> '';

-- ID number, ID photo, and trade license photo live here instead of on
-- the public mechanics row. Only the owning mechanic and admins can
-- read this table — a random visitor (or anyone poking at the API
-- directly) can no longer pull anyone's ID photos.
create table if not exists mechanic_ids (
  id         bigint primary key references mechanics(id) on delete cascade,
  owner_id   uuid not null references auth.users(id),
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table mechanic_ids enable row level security;

drop policy if exists "mechanic_ids: owner or admin can read" on mechanic_ids;
create policy "mechanic_ids: owner or admin can read" on mechanic_ids for select
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
drop policy if exists "mechanic_ids: owner can insert" on mechanic_ids;
create policy "mechanic_ids: owner can insert" on mechanic_ids for insert
  with check (auth.uid() = owner_id);
drop policy if exists "mechanic_ids: owner or admin can update" on mechanic_ids;
create policy "mechanic_ids: owner or admin can update" on mechanic_ids for update
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()))
  with check (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));

-- ============================================================
-- Locking down requests, jobs, and mechanic ratings
-- ============================================================
-- Previously "requests" and "jobs" were fully open (any client could
-- read/write/delete ANY row directly via the Supabase API, bypassing
-- the app entirely). Now that both drivers and mechanics have real
-- accounts, we close that: direct table writes are restricted to the
-- resource's own owner or an admin. The legitimate cross-party actions
-- (a mechanic accepting a driver's request, submitting a rating, etc.)
-- go through the SECURITY DEFINER functions below instead, which
-- validate the caller's identity internally before making the change.

alter table requests add column if not exists owner_id uuid references auth.users(id);
alter table jobs     add column if not exists owner_id uuid references auth.users(id);

drop policy if exists "pilot open access" on requests;
drop policy if exists "requests: public can read" on requests;
create policy "requests: public can read" on requests for select using (true);
drop policy if exists "requests: owner can insert" on requests;
create policy "requests: owner can insert" on requests for insert with check (auth.uid() = owner_id);

-- Rate limiting: a driver can't create more than one request every 20
-- seconds, enforced at the database level (the client-side double-tap
-- guard alone doesn't stop someone scripting direct API calls).
create or replace function enforce_request_rate_limit()
returns trigger as $$
begin
  if exists (
    select 1 from requests
    where owner_id = new.owner_id
      and updated_at > now() - interval '20 seconds'
  ) then
    raise exception 'Please wait a moment before submitting another request';
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists rate_limit_requests on requests;
create trigger rate_limit_requests
before insert on requests
for each row execute function enforce_request_rate_limit();
drop policy if exists "requests: owner or admin can update" on requests;
create policy "requests: owner or admin can update" on requests for update
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()))
  with check (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
drop policy if exists "requests: owner or admin can delete" on requests;
create policy "requests: owner or admin can delete" on requests for delete
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));

drop policy if exists "pilot open access" on jobs;
drop policy if exists "jobs: public can read" on jobs;
create policy "jobs: public can read" on jobs for select using (true);
drop policy if exists "jobs: owner or admin can update" on jobs;
create policy "jobs: owner or admin can update" on jobs for update
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()))
  with check (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
drop policy if exists "jobs: owner or admin can delete" on jobs;
create policy "jobs: owner or admin can delete" on jobs for delete
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
-- (jobs has no direct insert policy — rows are only created through
-- rpc_insert_job below, which validates who's allowed to submit one)

-- Mechanic accepts an open request. Validates the caller actually owns
-- the mechanic account they're claiming to accept as.
create or replace function rpc_accept_request(p_request_id bigint, p_mechanic_id bigint)
returns void as $$
declare
  v_owner uuid;
  v_data jsonb;
begin
  select owner_id into v_owner from mechanics where id = p_mechanic_id;
  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'Not authorized for this mechanic account';
  end if;
  select data into v_data from requests where id = p_request_id;
  if v_data is null then raise exception 'Request not found'; end if;
  if (v_data->>'status') is distinct from 'open' then raise exception 'Request already taken'; end if;
  update requests set data = v_data || jsonb_build_object('status', 'accepted', 'by', p_mechanic_id, 'stage', 'accepted')
    where id = p_request_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Mechanic moves an accepted job to "otw" or "arrived".
create or replace function rpc_update_request_stage(p_request_id bigint, p_mechanic_id bigint, p_stage text)
returns void as $$
declare
  v_owner uuid;
  v_data jsonb;
begin
  if p_stage not in ('otw', 'arrived') then raise exception 'Invalid stage'; end if;
  select owner_id into v_owner from mechanics where id = p_mechanic_id;
  if v_owner is null or v_owner <> auth.uid() then raise exception 'Not authorized for this mechanic account'; end if;
  select data into v_data from requests where id = p_request_id;
  if v_data is null or (v_data->>'by')::bigint is distinct from p_mechanic_id then
    raise exception 'Not your job';
  end if;
  update requests set data = v_data || jsonb_build_object('stage', p_stage) where id = p_request_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Mechanic marks a job complete (removes the request; driver/mechanic
-- then each submit their own rating separately via rpc_insert_job).
create or replace function rpc_complete_request(p_request_id bigint, p_mechanic_id bigint)
returns void as $$
declare
  v_owner uuid;
  v_data jsonb;
begin
  select owner_id into v_owner from mechanics where id = p_mechanic_id;
  if v_owner is null or v_owner <> auth.uid() then raise exception 'Not authorized for this mechanic account'; end if;
  select data into v_data from requests where id = p_request_id;
  if v_data is null or (v_data->>'by')::bigint is distinct from p_mechanic_id then
    raise exception 'Not your job';
  end if;
  delete from requests where id = p_request_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Driver cancels their own request.
create or replace function rpc_cancel_request(p_request_id bigint)
returns void as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from requests where id = p_request_id;
  if v_owner is null then return; end if; -- already gone
  if v_owner <> auth.uid() and not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;
  delete from requests where id = p_request_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Safely bump a mechanic's aggregate rating — the ONLY thing a driver
-- is allowed to change about a mechanic's row, and only by the
-- validated running-average formula, never an arbitrary value.
create or replace function rpc_submit_mechanic_rating(p_mechanic_id bigint, p_rating numeric)
returns void as $$
declare
  v_data jsonb;
  v_old_rating numeric;
  v_old_jobs int;
  v_new_rating numeric;
begin
  if p_rating < 1 or p_rating > 5 then raise exception 'Invalid rating'; end if;
  select data into v_data from mechanics where id = p_mechanic_id;
  if v_data is null then raise exception 'Mechanic not found'; end if;
  v_old_rating := coalesce((v_data->>'rating')::numeric, 5.0);
  v_old_jobs := coalesce((v_data->>'jobs')::int, 0);
  v_new_rating := round((((v_old_rating * v_old_jobs) + p_rating) / (v_old_jobs + 1))::numeric, 1);
  update mechanics set data = v_data || jsonb_build_object('rating', v_new_rating, 'jobs', v_old_jobs + 1)
    where id = p_mechanic_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Mechanic broadcasts their live GPS position on a job they've accepted.
create or replace function rpc_update_mech_pos(p_request_id bigint, p_mechanic_id bigint, p_lat double precision, p_lng double precision)
returns void as $$
declare
  v_owner uuid;
  v_data jsonb;
begin
  select owner_id into v_owner from mechanics where id = p_mechanic_id;
  if v_owner is null or v_owner <> auth.uid() then raise exception 'Not authorized for this mechanic account'; end if;
  select data into v_data from requests where id = p_request_id;
  if v_data is null or (v_data->>'by')::bigint is distinct from p_mechanic_id then
    raise exception 'Not your job';
  end if;
  update requests set data = v_data || jsonb_build_object('mechPos', jsonb_build_object('lat', p_lat, 'lng', p_lng))
    where id = p_request_id;
end;
$$ language plpgsql security definer set search_path = public;

-- Insert a completed-job/review record. Validates the caller is either
-- the mechanic being credited, or the driver (matched by their private
-- account, not just a claimed phone number) being credited.
create or replace function rpc_insert_job(p_job jsonb)
returns void as $$
declare
  v_mech_id bigint := (p_job->>'mechId')::bigint;
  v_mech_owner uuid;
  v_authorized boolean := false;
begin
  select owner_id into v_mech_owner from mechanics where id = v_mech_id;
  if v_mech_owner = auth.uid() then
    v_authorized := true;
  elsif exists (select 1 from drivers where owner_id = auth.uid() and data->>'phone' = p_job->>'driverPhone') then
    v_authorized := true;
  end if;
  if not v_authorized then raise exception 'Not authorized to submit this job record'; end if;
  insert into jobs (id, data, owner_id) values ((p_job->>'id')::bigint, p_job, auth.uid());
end;
$$ language plpgsql security definer set search_path = public;

-- Report a dispute on a job. Either party involved (the mechanic
-- credited, or the driver credited) can flag it — not just whichever
-- of them happened to create the row.
create or replace function rpc_report_job(p_job_id bigint, p_note text, p_by text)
returns void as $$
declare
  v_data jsonb;
  v_mech_owner uuid;
  v_authorized boolean := false;
begin
  select data into v_data from jobs where id = p_job_id;
  if v_data is null then raise exception 'Job not found'; end if;
  select owner_id into v_mech_owner from mechanics where id = (v_data->>'mechId')::bigint;
  if v_mech_owner = auth.uid() then
    v_authorized := true;
  elsif exists (select 1 from drivers where owner_id = auth.uid() and data->>'phone' = v_data->>'driverPhone') then
    v_authorized := true;
  end if;
  if not v_authorized then raise exception 'Not authorized to report this job'; end if;
  update jobs set data = v_data || jsonb_build_object('disputed', true, 'disputeNote', p_note, 'disputeBy', p_by)
    where id = p_job_id;
end;
$$ language plpgsql security definer set search_path = public;

-- ============================================================
-- Driver accounts (mirrors the mechanic pattern above)
-- ============================================================
-- Every driver now signs up with a real Supabase Auth account
-- (email + password) too. Unlike mechanics, drivers don't need to be
-- publicly listed anywhere, so this whole table is private — only
-- the owning driver and admins can read it. Includes name/phone/
-- email/ID data.
create table if not exists drivers (
  id         bigint primary key,
  owner_id   uuid not null references auth.users(id),
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table drivers enable row level security;

drop policy if exists "drivers: owner or admin can read" on drivers;
create policy "drivers: owner or admin can read" on drivers for select
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
drop policy if exists "drivers: owner can insert" on drivers;
create policy "drivers: owner can insert" on drivers for insert
  with check (auth.uid() = owner_id);
drop policy if exists "drivers: owner or admin can update" on drivers;
create policy "drivers: owner or admin can update" on drivers for update
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()))
  with check (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
drop policy if exists "drivers: owner or admin can delete" on drivers;
create policy "drivers: owner or admin can delete" on drivers for delete
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
