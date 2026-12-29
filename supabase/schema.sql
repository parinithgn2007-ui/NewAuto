-- Shivamogga Prepaid Auto & Traffic Police Management System (PS-05)
-- Optional Supabase schema matching src/data/mockData.js and src/lib/dataService.js

create table if not exists public.drivers (
  id text primary key,
  vehicle_number text not null unique,
  driver_name text not null,
  phone text not null,
  license_number text not null,
  stand text not null,
  permit_status text not null check (permit_status in ('Active', 'Pending', 'Expired', 'Revoked')),
  night_permit boolean not null default false,
  permit_valid_until date not null,
  badge_number text,
  fitness_valid_until date,
  insurance_valid_until date,
  created_at timestamptz not null default now()
);

create table if not exists public.inspections (
  id text primary key,
  vehicle_number text not null,
  driver_name text not null,
  stand text not null,
  officer_name text not null,
  result text not null check (result in ('Passed', 'Warning', 'Violation')),
  violation_type text,
  notes text,
  fine_amount integer not null default 0,
  inspected_at timestamptz not null default now()
);

create table if not exists public.grievances (
  id text primary key,
  vehicle_number text not null,
  stand text not null,
  category text not null,
  description text not null,
  reporter_name text,
  reporter_phone text,
  status text not null default 'Open' check (status in ('Open', 'Resolved')),
  resolution_note text,
  evidence_filename text,
  evidence_size bigint,
  evidence_mime text,
  evidence_hash text,
  evidence_timestamp timestamptz,
  evidence_source text,
  evidence_status text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- If upgrading an existing grievances table, add optional evidence columns:
alter table public.grievances add column if not exists evidence_filename text;
alter table public.grievances add column if not exists evidence_size bigint;
alter table public.grievances add column if not exists evidence_mime text;
alter table public.grievances add column if not exists evidence_hash text;
alter table public.grievances add column if not exists evidence_timestamp timestamptz;
alter table public.grievances add column if not exists evidence_source text;
alter table public.grievances add column if not exists evidence_status text;

-- Enable Row Level Security (adjust policies for production authentication)
alter table public.drivers enable row level security;
alter table public.inspections enable row level security;
alter table public.grievances enable row level security;

create policy "Demo read drivers" on public.drivers for select using (true);
create policy "Demo write drivers" on public.drivers for all using (true) with check (true);

create policy "Demo read inspections" on public.inspections for select using (true);
create policy "Demo write inspections" on public.inspections for all using (true) with check (true);

create policy "Demo read grievances" on public.grievances for select using (true);
create policy "Demo write grievances" on public.grievances for all using (true) with check (true);
