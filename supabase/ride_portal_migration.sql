-- PS-05 ride portal backend extension. Run after the existing schema.sql in Supabase SQL Editor.
-- This adds real persisted registration, availability, ride, fare and night-permit data.
-- Existing demo tables are intentionally left unchanged.

create table if not exists public.driver_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  full_name text not null,
  mobile text not null,
  address text not null,
  photo_path text,
  license_number text not null,
  license_valid_until date not null,
  vehicle_number text not null unique,
  vehicle_type text not null default 'Auto Rickshaw',
  rc_number text not null,
  rc_document_path text,
  insurance_document_path text,
  insurance_valid_until date not null,
  fitness_document_path text,
  fitness_valid_until date not null,
  verification_status text not null default 'PENDING_VERIFICATION'
    check (verification_status in ('PENDING_VERIFICATION','VERIFIED','REJECTED','SUSPENDED')),
  vehicle_status text not null default 'PENDING'
    check (vehicle_status in ('PENDING','APPROVED','REJECTED','SUSPENDED')),
  verification_remarks text,
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  online boolean not null default false,
  available boolean not null default false,
  latitude double precision,
  longitude double precision,
  location_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fare_config (
  id text primary key,
  daytime_base numeric(10,2) not null,
  daytime_included_km numeric(6,2) not null default 1.5,
  daytime_per_km numeric(10,2) not null,
  night_base numeric(10,2) not null,
  night_included_km numeric(6,2) not null default 1.5,
  night_per_km numeric(10,2) not null,
  night_start time not null default '22:00',
  night_end time not null default '06:00',
  max_trip_km numeric(6,2) not null default 10,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.fare_config (id, daytime_base, daytime_included_km, daytime_per_km, night_base, night_included_km, night_per_km)
values ('shivamogga-demo', 10, 1.5, 10, 20, 1.5, 12)
on conflict (id) do nothing;

create table if not exists public.night_permits (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.driver_profiles(id) on delete cascade,
  vehicle_number text not null,
  requested_valid_until date not null,
  status text not null default 'PENDING'
    check (status in ('PENDING','APPROVED','REJECTED','REVOKED','EXPIRED')),
  officer_remarks text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ride_requests (
  id uuid primary key default gen_random_uuid(),
  passenger_user_id uuid references auth.users(id) on delete set null,
  passenger_name text not null,
  passenger_phone text,
  pickup_label text not null,
  pickup_lat double precision,
  pickup_lng double precision,
  destination_label text not null,
  destination_lat double precision,
  destination_lng double precision,
  distance_km numeric(6,2) not null check (distance_km > 0 and distance_km <= 10),
  fare_breakdown jsonb not null,
  estimated_fare numeric(10,2) not null,
  status text not null default 'REQUESTED'
    check (status in ('REQUESTED','OFFERED_TO_DRIVER','DRIVER_ACCEPTED','PASSENGER_CONFIRMATION_PENDING','CONFIRMED','DRIVER_ARRIVING','IN_PROGRESS','COMPLETED','CANCELLED_BY_DRIVER','CANCELLED_BY_PASSENGER','REJECTED','EXPIRED')),
  assigned_driver_id uuid references public.driver_profiles(id),
  expires_at timestamptz not null default (now() + interval '2 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ride_offers (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.ride_requests(id) on delete cascade,
  driver_id uuid not null references public.driver_profiles(id) on delete cascade,
  status text not null default 'OFFERED' check (status in ('OFFERED','ACCEPTED','REJECTED','EXPIRED','PASSENGER_DECLINED')),
  offered_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (ride_id, driver_id)
);

create index if not exists driver_profiles_online_location_idx
  on public.driver_profiles (online, available, verification_status, vehicle_status);
create index if not exists ride_requests_status_expiry_idx
  on public.ride_requests (status, expires_at);
create index if not exists ride_offers_driver_status_idx
  on public.ride_offers (driver_id, status, offered_at desc);

alter table public.driver_profiles enable row level security;
alter table public.fare_config enable row level security;
alter table public.night_permits enable row level security;
alter table public.ride_requests enable row level security;
alter table public.ride_offers enable row level security;

-- Drivers may see/update their own profile, but cannot self-approve it.
create policy "Driver can read own profile" on public.driver_profiles
  for select to authenticated using (user_id = auth.uid());
create policy "Driver can submit own profile" on public.driver_profiles
  for insert to authenticated with check (user_id = auth.uid() and verification_status = 'PENDING_VERIFICATION' and vehicle_status = 'PENDING');
create policy "Driver can update own non-review fields" on public.driver_profiles
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and verification_status = 'PENDING_VERIFICATION' and vehicle_status = 'PENDING');

create policy "Fare config authenticated read" on public.fare_config
  for select to authenticated using (true);
create policy "Police admin manage fare config" on public.fare_config
  for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('police','admin'))
  with check ((auth.jwt()->'app_metadata'->>'role') in ('police','admin'));

create policy "Driver read own permits" on public.night_permits
  for select to authenticated using (driver_id in (select id from public.driver_profiles where user_id = auth.uid()));
create policy "Driver apply own permit" on public.night_permits
  for insert to authenticated with check (driver_id in (select id from public.driver_profiles where user_id = auth.uid()) and status = 'PENDING');
create policy "Police manage night permits" on public.night_permits
  for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('police','admin'))
  with check ((auth.jwt()->'app_metadata'->>'role') in ('police','admin'));

create policy "Passenger read own rides" on public.ride_requests
  for select to authenticated using (passenger_user_id = auth.uid() or assigned_driver_id in (select id from public.driver_profiles where user_id = auth.uid()) or (auth.jwt()->'app_metadata'->>'role') in ('police','admin'));
create policy "Passenger create ride" on public.ride_requests
  for insert to authenticated with check (passenger_user_id = auth.uid() and status = 'REQUESTED');
create policy "Assigned passenger or driver update ride" on public.ride_requests
  for update to authenticated using (passenger_user_id = auth.uid() or assigned_driver_id in (select id from public.driver_profiles where user_id = auth.uid()) or (auth.jwt()->'app_metadata'->>'role') in ('police','admin'))
  with check (passenger_user_id = auth.uid() or assigned_driver_id in (select id from public.driver_profiles where user_id = auth.uid()) or (auth.jwt()->'app_metadata'->>'role') in ('police','admin'));

create policy "Driver read own ride offers" on public.ride_offers
  for select to authenticated using (driver_id in (select id from public.driver_profiles where user_id = auth.uid()) or ride_id in (select id from public.ride_requests where passenger_user_id = auth.uid()) or (auth.jwt()->'app_metadata'->>'role') in ('police','admin'));
create policy "Police/admin manage offers" on public.ride_offers
  for all to authenticated using ((auth.jwt()->'app_metadata'->>'role') in ('police','admin'))
  with check ((auth.jwt()->'app_metadata'->>'role') in ('police','admin'));

-- SECURITY NOTE: Accept/confirm/status transitions and fare computation should be exposed
-- through server-side RPC/Edge Functions. Do not allow direct client updates of statuses
-- in production; this starter migration only establishes the normalized schema and RLS.
