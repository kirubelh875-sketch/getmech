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
