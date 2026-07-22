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

-- Row Level Security: enabled, with open policies for requests/jobs
-- during the PILOT phase (see note at the bottom of this file).
alter table mechanics enable row level security;
alter table requests  enable row level security;
alter table jobs      enable row level security;

drop policy if exists "pilot open access" on requests;
create policy "pilot open access" on requests for all using (true) with check (true);

drop policy if exists "pilot open access" on jobs;
create policy "pilot open access" on jobs for all using (true) with check (true);

-- Realtime: broadcast every change to all connected devices.
-- Safe to re-run: only adds a table to the publication if it isn't
-- already in it.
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

-- Blocks changes to the "verified" field on mechanics unless the
-- logged-in user is in the admins table — stops someone from setting
-- verified=true on themselves from the browser console.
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
$$ language plpgsql security definer;

drop trigger if exists enforce_mechanic_verification on mechanics;
create trigger enforce_mechanic_verification
before update on mechanics
for each row execute function protect_mechanic_verification();

-- ============================================================
-- Ownership + private ID documents
-- ============================================================
-- Every mechanic now signs up with a real Supabase Auth account
-- (email + password). owner_id ties their row to that account so
-- only they (or an admin) can edit or delete it.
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

-- ID number, ID photo, and trade license photo live here instead of on
-- the public mechanics row. Only the owning mechanic and admins can
-- read this table.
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

-- NOTE: "requests" and "jobs" are still on the open pilot policy —
-- they hold driver names/phone/photos (no ID numbers), and locking
-- them down the same way needs drivers to have accounts too
-- (anonymous auth would work well here). Ask when you're ready for
-- that pass.