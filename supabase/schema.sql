-- ============================================================
-- GetMech database schema
-- Run the whole file in: Supabase Dashboard > SQL Editor > Run
--
-- Safe on a new project and on an existing one. It keeps existing
-- rows, moves private contact details out of shared tables, and
-- replaces all older policies and functions.
--
-- Access model
--   mechanics         signed-in users read; owner edits; admins manage
--   mechanic_ids      owner and admins only
--   drivers           owner and admins only
--   requests          the driver, eligible mechanics and admins
--   request_private   the driver, the assigned mechanic and admins
--   jobs              the driver, the mechanic and admins
--   job_parties       no direct access (proof of who did which job)
--   request_limits    no direct access (rate limiting)
-- Requests, jobs and ratings are written only by the functions below.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------
create table if not exists mechanics (
  id         bigint primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table mechanics add column if not exists owner_id uuid references auth.users(id);

create table if not exists requests (
  id         bigint primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table requests add column if not exists owner_id uuid references auth.users(id);

create table if not exists jobs (
  id         bigint primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table jobs add column if not exists owner_id     uuid references auth.users(id);
alter table jobs add column if not exists driver_owner uuid;
alter table jobs add column if not exists mech_owner   uuid;

create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- ID numbers, ID photos and trade licenses.
create table if not exists mechanic_ids (
  id         bigint primary key references mechanics(id) on delete cascade,
  owner_id   uuid not null references auth.users(id),
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists drivers (
  id         bigint primary key,
  owner_id   uuid not null references auth.users(id),
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Driver name, phone, email, exact position and the mechanic's live
-- position. Shared only between the two people on the job.
create table if not exists request_private (
  id           bigint primary key references requests(id) on delete cascade,
  driver_owner uuid not null,
  mech_owner   uuid,
  data         jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

-- One row per accepted request. Outlives the request, so a review can
-- be checked against a job that really happened.
create table if not exists job_parties (
  request_id     bigint primary key,
  driver_owner   uuid not null,
  mechanic_id    bigint not null,
  mech_owner     uuid not null,
  driver_name    text,
  driver_phone   text,
  problem        text,
  accepted_at    timestamptz not null default now(),
  arrived_at     timestamptz,
  driver_rated_at timestamptz,
  mech_rated_at   timestamptz
);

create table if not exists request_limits (
  user_id      uuid primary key,
  last_request timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Remove every older policy, trigger and function
-- ------------------------------------------------------------
do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('mechanics','requests','jobs','admins','mechanic_ids','drivers',
                        'request_private','job_parties','request_limits')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

drop trigger if exists enforce_mechanic_verification on mechanics;
drop trigger if exists rate_limit_requests on requests;
drop trigger if exists guard_mechanics on mechanics;
drop trigger if exists guard_mechanic_ids on mechanic_ids;
drop trigger if exists guard_drivers on drivers;

drop function if exists protect_mechanic_verification();
drop function if exists enforce_request_rate_limit();
drop function if exists rpc_submit_mechanic_rating(bigint, numeric);
drop function if exists rpc_insert_job(jsonb);
drop function if exists rpc_create_request(jsonb);
drop function if exists rpc_accept_request(bigint, bigint);
drop function if exists rpc_update_request_stage(bigint, bigint, text);
drop function if exists rpc_complete_request(bigint, bigint);
drop function if exists rpc_cancel_request(bigint);
drop function if exists rpc_update_mech_pos(bigint, bigint, double precision, double precision);
drop function if exists rpc_submit_review(bigint, integer, text, text, text);
drop function if exists rpc_report_job(bigint, text, text);
drop function if exists rpc_report_job(bigint, text);

-- ------------------------------------------------------------
-- Move existing data to the new layout
-- ------------------------------------------------------------
insert into request_private (id, driver_owner, mech_owner, data)
select r.id, r.owner_id, m.owner_id,
       jsonb_strip_nulls(jsonb_build_object(
         'driver', r.data->'driver', 'phone', r.data->'phone', 'email', r.data->'email',
         'pos', r.data->'pos', 'mechPos', r.data->'mechPos'))
from requests r
left join mechanics m on m.id = (r.data->>'by')::bigint
where r.owner_id is not null
on conflict (id) do nothing;

insert into job_parties (request_id, driver_owner, mechanic_id, mech_owner, driver_name, driver_phone, problem, arrived_at)
select r.id, r.owner_id, m.id, m.owner_id, r.data->>'driver', r.data->>'phone', r.data->>'problem',
       case when r.data->>'stage' = 'arrived' then now() end
from requests r
join mechanics m on m.id = (r.data->>'by')::bigint
where r.owner_id is not null and m.owner_id is not null
on conflict (request_id) do nothing;

update requests set data = data - 'driver' - 'phone' - 'email' - 'pos' - 'mechPos'
where data ?| array['driver','phone','email','pos','mechPos'];

update jobs j set mech_owner = m.owner_id
from mechanics m
where j.mech_owner is null and m.id = (j.data->>'mechId')::bigint;

update jobs j set driver_owner = d.owner_id
from drivers d
where j.driver_owner is null
  and coalesce(j.data->>'driverPhone', '') <> ''
  and d.data->>'phone' = j.data->>'driverPhone';

update jobs set data = data || jsonb_build_object('driverOwner', driver_owner)
where driver_owner is not null and not data ? 'driverOwner';

-- ID details must never sit on the shared mechanics row.
update mechanics
set data = data - 'idType' - 'idNumber' - 'idPhoto' - 'licenseDoc' - 'ownerId' - 'owner_id' - 'role'
where data ?| array['idType','idNumber','idPhoto','licenseDoc','ownerId','owner_id','role'];

drop index if exists mechanics_unique_phone;
create unique index mechanics_unique_phone on mechanics ((data->>'phone'))
  where data->>'phone' is not null and data->>'phone' <> '';
create index if not exists mechanics_owner on mechanics (owner_id);
create index if not exists drivers_owner on drivers (owner_id);
create index if not exists requests_owner on requests (owner_id);

-- ------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------
create or replace function is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- The caller's own mechanic listing, unless it is suspended.
create or replace function my_mechanic_id()
returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select id from mechanics
  where owner_id = auth.uid() and (data->>'suspended') is distinct from 'true'
  order by id limit 1;
$$;

-- Uploaded photos are stored as data URLs. Refusing anything else stops
-- a row from loading a remote image in another user's browser.
create or replace function is_safe_photo(p text)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p is null or p = '' or (p ~ '^data:image/(jpeg|png|webp);base64,' and length(p) < 2000000);
$$;

-- ------------------------------------------------------------
-- Triggers: rules for rows that users write directly
-- ------------------------------------------------------------
-- These run as the calling user, so current_user is 'authenticated' for
-- a direct API write and the function owner inside the functions below.
create or replace function guard_mechanics()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.data := new.data - 'idType' - 'idNumber' - 'idPhoto' - 'licenseDoc' - 'ownerId' - 'owner_id' - 'role';
  new.updated_at := now();
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if not is_safe_photo(new.data->>'photo') then raise exception 'Invalid photo'; end if;
  if length(new.data::text) > 2100000 then raise exception 'Profile is too large'; end if;
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.owner_id := old.owner_id;
  end if;
  if is_admin() then return new; end if;

  if tg_op = 'INSERT' then
    if exists (select 1 from mechanics where owner_id = auth.uid()) then
      raise exception 'This account already has a mechanic listing';
    end if;
    new.data := (new.data - 'suspended')
      || jsonb_build_object('id', new.id, 'verified', false, 'rating', 5.0, 'jobs', 0);
  else
    -- Owners cannot change what admins and reviews control.
    new.data := (new.data - 'suspended')
      || jsonb_build_object('id', old.id,
           'verified', coalesce(old.data->'verified', 'false'::jsonb),
           'rating',   coalesce(old.data->'rating', '5.0'::jsonb),
           'jobs',     coalesce(old.data->'jobs', '0'::jsonb));
    if old.data ? 'suspended' then
      new.data := new.data || jsonb_build_object('suspended', old.data->'suspended');
    end if;
  end if;
  return new;
end $$;
create trigger guard_mechanics before insert or update on mechanics
  for each row execute function guard_mechanics();

create or replace function guard_private_row()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if length(new.data::text) > 4200000 then raise exception 'Profile is too large'; end if;
  if not is_safe_photo(new.data->>'idPhoto') or not is_safe_photo(new.data->>'licenseDoc') then
    raise exception 'Invalid photo';
  end if;
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.owner_id := old.owner_id;
  end if;
  return new;
end $$;
create trigger guard_mechanic_ids before insert or update on mechanic_ids
  for each row execute function guard_private_row();
create trigger guard_drivers before insert or update on drivers
  for each row execute function guard_private_row();

-- ------------------------------------------------------------
-- Functions the app calls
-- ------------------------------------------------------------
create or replace function rpc_create_request(p_request jsonb)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_id   bigint;
  v_mech bigint;
  v_last timestamptz;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from drivers where owner_id = v_uid) then
    raise exception 'A driver account is required';
  end if;
  if coalesce(p_request->>'problem', '') not in ('wheel','battery','towing','engine','fuel','idk') then
    raise exception 'Unknown problem type';
  end if;
  if not is_safe_photo(p_request->>'photoUrl') then raise exception 'Invalid photo'; end if;
  if coalesce(jsonb_typeof(p_request->'pos'->'lat') = 'number'
          and jsonb_typeof(p_request->'pos'->'lng') = 'number', false) is false then
    raise exception 'Location is required';
  end if;

  insert into request_limits (user_id, last_request) values (v_uid, '-infinity') on conflict do nothing;
  select last_request into v_last from request_limits where user_id = v_uid for update;
  if v_last > now() - interval '20 seconds' then
    raise exception 'Please wait a moment before submitting another request';
  end if;
  update request_limits set last_request = now() where user_id = v_uid;

  if coalesce((p_request->>'sos')::boolean, false) is false and p_request ? 'mechId' then
    v_mech := (p_request->>'mechId')::bigint;
    if v_mech is not null and not exists (
      select 1 from mechanics where id = v_mech and (data->>'suspended') is distinct from 'true') then
      raise exception 'Mechanic not found';
    end if;
  end if;

  -- One open request per driver.
  delete from requests where owner_id = v_uid and data->>'status' = 'open';

  v_id := (extract(epoch from clock_timestamp()) * 1000)::bigint * 1000 + floor(random() * 1000)::bigint;
  insert into requests (id, owner_id, data) values (v_id, v_uid, jsonb_strip_nulls(jsonb_build_object(
    'id', v_id,
    'problem', p_request->>'problem',
    'area', left(p_request->>'area', 40),
    'note', left(p_request->>'note', 300),
    'time', left(p_request->>'time', 40),
    'photoUrl', nullif(p_request->>'photoUrl', ''),
    'mechId', v_mech,
    'sos', coalesce((p_request->>'sos')::boolean, false),
    'status', 'open')));
  insert into request_private (id, driver_owner, data)
  select v_id, v_uid, jsonb_build_object(
    'driver', left(d.data->>'name', 100),
    'phone', left(d.data->>'phone', 30),
    'email', left(d.data->>'email', 200),
    'pos', jsonb_build_object('lat', p_request->'pos'->'lat', 'lng', p_request->'pos'->'lng'))
  from drivers d where d.owner_id = v_uid order by d.id limit 1;
  return v_id;
end $$;

-- Returns the driver's contact details to the mechanic who got the job.
create or replace function rpc_accept_request(p_request_id bigint, p_mechanic_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_req  requests%rowtype;
  v_priv request_private%rowtype;
begin
  if v_uid is null or my_mechanic_id() is distinct from p_mechanic_id then
    raise exception 'Not authorized for this mechanic account';
  end if;
  select * into v_req from requests where id = p_request_id for update;
  if not found then raise exception 'Request not found'; end if;
  if v_req.data->>'status' is distinct from 'open' then raise exception 'Request already taken'; end if;
  if (v_req.data->>'mechId')::bigint <> p_mechanic_id then
    raise exception 'This request was sent to another mechanic';
  end if;
  if v_req.owner_id is null or v_req.owner_id = v_uid then
    raise exception 'You cannot accept this request';
  end if;

  update requests
  set data = data || jsonb_build_object('status', 'accepted', 'by', p_mechanic_id, 'stage', 'accepted'),
      updated_at = now()
  where id = p_request_id;
  update request_private set mech_owner = v_uid, updated_at = now()
  where id = p_request_id returning * into v_priv;
  insert into job_parties (request_id, driver_owner, mechanic_id, mech_owner, driver_name, driver_phone, problem)
  values (p_request_id, v_req.owner_id, p_mechanic_id, v_uid,
          v_priv.data->>'driver', v_priv.data->>'phone', v_req.data->>'problem');
  return v_priv.data;
end $$;

create or replace function rpc_update_request_stage(p_request_id bigint, p_mechanic_id bigint, p_stage text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_stage text;
begin
  if not exists (select 1 from job_parties
                 where request_id = p_request_id and mechanic_id = p_mechanic_id and mech_owner = auth.uid()) then
    raise exception 'Not your job';
  end if;
  select data->>'stage' into v_stage from requests where id = p_request_id for update;
  if not found then raise exception 'Request not found'; end if;
  if (v_stage, p_stage) not in (('accepted', 'otw'), ('otw', 'arrived')) then raise exception 'Invalid stage'; end if;
  update requests set data = data || jsonb_build_object('stage', p_stage), updated_at = now() where id = p_request_id;
  if p_stage = 'arrived' then
    update job_parties set arrived_at = now() where request_id = p_request_id;
  end if;
end $$;

create or replace function rpc_update_mech_pos(p_request_id bigint, p_mechanic_id bigint, p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_lat is null or p_lng is null or not (p_lat between -90 and 90 and p_lng between -180 and 180) then
    raise exception 'Invalid position';
  end if;
  update request_private rp
  set data = rp.data || jsonb_build_object('mechPos', jsonb_build_object('lat', p_lat, 'lng', p_lng)), updated_at = now()
  from requests r
  where rp.id = p_request_id and r.id = rp.id and rp.mech_owner = auth.uid()
    and (r.data->>'by')::bigint = p_mechanic_id and r.data->>'stage' in ('accepted', 'otw');
  if not found then raise exception 'Not your job'; end if;
end $$;

create or replace function rpc_complete_request(p_request_id bigint, p_mechanic_id bigint)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from job_parties
                 where request_id = p_request_id and mechanic_id = p_mechanic_id
                   and mech_owner = auth.uid() and arrived_at is not null) then
    raise exception 'Not your job';
  end if;
  delete from requests where id = p_request_id;
end $$;

create or replace function rpc_cancel_request(p_request_id bigint)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select owner_id into v_owner from requests where id = p_request_id;
  if not found then return; end if;
  if v_owner is distinct from auth.uid() and not is_admin() then raise exception 'Not authorized'; end if;
  delete from requests where id = p_request_id;
end $$;

-- One review per person per job, and only after the mechanic arrived.
-- A driver's review also updates the mechanic's average rating.
create or replace function rpc_submit_review(p_request_id bigint, p_rating integer, p_review text, p_price text, p_pay text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_p    job_parties%rowtype;
  v_mech jsonb;
  v_jobs int;
  v_job  jsonb;
  v_id   bigint;
  v_is_driver boolean;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Invalid rating'; end if;
  select * into v_p from job_parties where request_id = p_request_id for update;
  if not found or v_uid not in (v_p.driver_owner, v_p.mech_owner) then raise exception 'Not your job'; end if;
  if v_p.arrived_at is null then raise exception 'This job is not finished yet'; end if;
  v_is_driver := v_uid = v_p.driver_owner;
  if (v_is_driver and v_p.driver_rated_at is not null) or (not v_is_driver and v_p.mech_rated_at is not null) then
    raise exception 'You already reviewed this job';
  end if;

  select data into v_mech from mechanics where id = v_p.mechanic_id for update;
  if v_is_driver then
    update job_parties set driver_rated_at = now() where request_id = p_request_id;
    if v_mech is not null then
      v_jobs := coalesce((v_mech->>'jobs')::int, 0);
      update mechanics set data = data || jsonb_build_object(
        'rating', round((coalesce((v_mech->>'rating')::numeric, 5.0) * v_jobs + p_rating) / (v_jobs + 1), 1),
        'jobs', v_jobs + 1)
      where id = v_p.mechanic_id;
    end if;
  else
    update job_parties set mech_rated_at = now() where request_id = p_request_id;
  end if;

  v_id := (extract(epoch from clock_timestamp()) * 1000)::bigint * 1000 + floor(random() * 1000)::bigint;
  v_job := jsonb_build_object(
    'id', v_id, 'driverOwner', v_p.driver_owner, 'driverPhone', v_p.driver_phone, 'driverName', v_p.driver_name,
    'mechId', v_p.mechanic_id, 'mechName', v_mech->>'name', 'problem', v_p.problem,
    'price', left(coalesce(p_price, '—'), 20), 'pay', left(coalesce(p_pay, '—'), 40),
    'rating', p_rating, 'review', nullif(left(trim(p_review), 1000), ''),
    'date', to_char(now() at time zone 'Africa/Addis_Ababa', 'FMDD Mon YYYY'));
  insert into jobs (id, data, owner_id, driver_owner, mech_owner)
  values (v_id, v_job, v_uid, v_p.driver_owner, v_p.mech_owner);
  return v_job;
end $$;

create or replace function rpc_report_job(p_job_id bigint, p_note text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_job jobs%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Describe the problem'; end if;
  select * into v_job from jobs where id = p_job_id for update;
  if not found or not coalesce(auth.uid() = v_job.driver_owner or auth.uid() = v_job.mech_owner, false) then
    raise exception 'Not authorized to report this job';
  end if;
  if (v_job.data->>'disputed') = 'true' then raise exception 'This job was already reported'; end if;
  update jobs set data = data || jsonb_build_object(
      'disputed', true, 'disputeNote', left(trim(p_note), 1000),
      'disputeBy', case when auth.uid() = v_job.driver_owner then 'driver' else 'mechanic' end),
    updated_at = now()
  where id = p_job_id;
end $$;

-- ------------------------------------------------------------
-- Row Level Security
-- ------------------------------------------------------------
alter table mechanics       enable row level security;
alter table requests        enable row level security;
alter table jobs            enable row level security;
alter table admins          enable row level security;
alter table mechanic_ids    enable row level security;
alter table drivers         enable row level security;
alter table request_private enable row level security;
alter table job_parties     enable row level security;
alter table request_limits  enable row level security;

create policy "mechanics: signed-in read" on mechanics for select to authenticated using (true);
create policy "mechanics: owner insert" on mechanics for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "mechanics: owner or admin update" on mechanics for update to authenticated
  using (owner_id = (select auth.uid()) or (select is_admin()));
-- A suspended mechanic cannot delete the listing to start over clean.
create policy "mechanics: owner or admin delete" on mechanics for delete to authenticated
  using ((owner_id = (select auth.uid()) and (data->>'suspended') is distinct from 'true') or (select is_admin()));

create policy "admins: read own row" on admins for select to authenticated using (user_id = (select auth.uid()));

create policy "mechanic_ids: owner or admin read" on mechanic_ids for select to authenticated
  using (owner_id = (select auth.uid()) or (select is_admin()));
create policy "mechanic_ids: owner insert" on mechanic_ids for insert to authenticated
  with check (owner_id = (select auth.uid())
    and exists (select 1 from mechanics m where m.id = mechanic_ids.id and m.owner_id = (select auth.uid())));
create policy "mechanic_ids: owner update" on mechanic_ids for update to authenticated
  using (owner_id = (select auth.uid()));

create policy "drivers: owner or admin read" on drivers for select to authenticated
  using (owner_id = (select auth.uid()) or (select is_admin()));
create policy "drivers: owner insert" on drivers for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "drivers: owner update" on drivers for update to authenticated
  using (owner_id = (select auth.uid()));
create policy "drivers: owner or admin delete" on drivers for delete to authenticated
  using (owner_id = (select auth.uid()) or (select is_admin()));

-- Mechanics see broadcast requests, requests sent to them, and their own jobs.
create policy "requests: driver, eligible mechanic or admin read" on requests for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select is_admin())
    or ((select my_mechanic_id()) is not null
        and coalesce((data->>'mechId')::bigint, (select my_mechanic_id())) = (select my_mechanic_id()))
  );

create policy "request_private: both parties or admin read" on request_private for select to authenticated
  using (driver_owner = (select auth.uid()) or mech_owner = (select auth.uid()) or (select is_admin()));

create policy "jobs: both parties or admin read" on jobs for select to authenticated
  using (driver_owner = (select auth.uid()) or mech_owner = (select auth.uid())
    or owner_id = (select auth.uid()) or (select is_admin()));

-- ------------------------------------------------------------
-- Privileges: visitors who are not signed in get nothing
-- ------------------------------------------------------------
revoke all on mechanics, requests, jobs, admins, mechanic_ids, drivers,
              request_private, job_parties, request_limits from public, anon, authenticated;
grant select, insert, update, delete on mechanics, drivers to authenticated;
grant select, insert, update on mechanic_ids to authenticated;
grant select on requests, request_private, jobs, admins to authenticated;

revoke all on function
  is_admin(), my_mechanic_id(), is_safe_photo(text), guard_mechanics(), guard_private_row(),
  rpc_create_request(jsonb), rpc_accept_request(bigint, bigint),
  rpc_update_request_stage(bigint, bigint, text),
  rpc_update_mech_pos(bigint, bigint, double precision, double precision),
  rpc_complete_request(bigint, bigint), rpc_cancel_request(bigint),
  rpc_submit_review(bigint, integer, text, text, text), rpc_report_job(bigint, text)
from public, anon, authenticated;
grant execute on function
  is_admin(), my_mechanic_id(), is_safe_photo(text),
  rpc_create_request(jsonb), rpc_accept_request(bigint, bigint),
  rpc_update_request_stage(bigint, bigint, text),
  rpc_update_mech_pos(bigint, bigint, double precision, double precision),
  rpc_complete_request(bigint, bigint), rpc_cancel_request(bigint),
  rpc_submit_review(bigint, integer, text, text, text), rpc_report_job(bigint, text)
to authenticated;

-- ------------------------------------------------------------
-- Realtime (follows the read policies above)
-- ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['mechanics', 'requests', 'request_private', 'jobs'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;

-- ------------------------------------------------------------
-- Adding an admin
--   1. Authentication > Users > Add user
--   2. insert into admins (user_id) values ('the-user-uuid');
-- ------------------------------------------------------------
