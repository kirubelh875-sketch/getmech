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
alter publication supabase_realtime add table mechanics;
alter publication supabase_realtime add table requests;
alter publication supabase_realtime add table jobs;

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
-- only they (or an admin) can edit or delete it — no more "anyone
-- can overwrite anyone's listing" from the open pilot policy.
alter table mechanics add column if not exists owner_id uuid references auth.users(id);

drop policy if exists "pilot open access" on mechanics;
create policy "mechanics: public can read" on mechanics for select using (true);
create policy "mechanics: owner can insert" on mechanics for insert with check (auth.uid() = owner_id);
create policy "mechanics: owner or admin can update" on mechanics for update
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()))
  with check (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));
create policy "mechanics: owner or admin can delete" on mechanics for delete
  using (auth.uid() = owner_id or exists (select 1 from admins where user_id = auth.uid()));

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

-- NOTE: "requests" and "jobs" are still on the open pilot policy —
-- they hold driver names/phone/photos (no ID numbers), and locking
-- them down the same way needs drivers to have accounts too
-- (anonymous auth would work well here). Ask when you're ready for
-- that pass.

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
