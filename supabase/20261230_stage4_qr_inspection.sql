-- NewAuto / PS-05 Stage 4: private QR registry + authenticated police inspection ledger
-- ADDITIVE ONLY. Apply after Stage 1 identity, ride_portal_migration, Stage 2 vehicles and Stage 3 review RPCs.
-- Does not replace legacy public demo QR/inspection UI or change legacy tables.
-- QR payloads are opaque random tokens. Never encode names, phone numbers, license or document data.

begin;

create table if not exists public.vehicle_qr_tokens (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  token_hash text not null unique,
  token_version integer not null default 1 check (token_version > 0),
  active boolean not null default true,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (vehicle_id, token_version)
);

create table if not exists public.ps05_inspection_records (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  driver_profile_id uuid not null references public.driver_profiles(id) on delete restrict,
  officer_user_id uuid not null references auth.users(id) on delete restrict,
  result text not null check (result in ('PASSED','WARNING','VIOLATION')),
  violation_type text,
  notes text,
  fine_amount integer not null default 0 check (fine_amount >= 0),
  inspected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check ((result <> 'VIOLATION') or nullif(trim(coalesce(violation_type,'')),'') is not null)
);

create index if not exists ps05_inspections_vehicle_date_idx
  on public.ps05_inspection_records(vehicle_id, inspected_at desc);
create index if not exists ps05_inspections_officer_date_idx
  on public.ps05_inspection_records(officer_user_id, inspected_at desc);

alter table public.vehicle_qr_tokens enable row level security;
alter table public.ps05_inspection_records enable row level security;

drop policy if exists "Police admin read QR registry" on public.vehicle_qr_tokens;
create policy "Police admin read QR registry" on public.vehicle_qr_tokens
for select to authenticated using (public.ps05_has_role('police') or public.ps05_has_role('admin'));

drop policy if exists "Police admin read inspection records" on public.ps05_inspection_records;
create policy "Police admin read inspection records" on public.ps05_inspection_records
for select to authenticated using (public.ps05_has_role('police') or public.ps05_has_role('admin'));

-- Hashes only are stored. Client sends a random token; database hashes and looks it up.
create or replace function public.ps05_issue_vehicle_qr(p_vehicle_id uuid)
returns text language plpgsql security definer set search_path = public, extensions
as $$
declare v_vehicle public.vehicles%rowtype; v_token text; v_hash text; v_version integer;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only police/admin can issue or rotate vehicle QR tokens.';
  end if;
  select * into v_vehicle from public.vehicles where id=p_vehicle_id for update;
  if not found then raise exception 'Vehicle not found.'; end if;
  update public.vehicle_qr_tokens set active=false,revoked_at=now()
    where vehicle_id=p_vehicle_id and active=true;
  select coalesce(max(token_version),0)+1 into v_version
    from public.vehicle_qr_tokens where vehicle_id=p_vehicle_id;
  v_token := encode(gen_random_bytes(32),'hex');
  v_hash := encode(digest(v_token,'sha256'),'hex');
  insert into public.vehicle_qr_tokens(vehicle_id,token_hash,token_version,active,issued_by)
    values(p_vehicle_id,v_hash,v_version,true,auth.uid());
  return v_token;
end;
$$;

-- Public verification intentionally returns only plate, vehicle type and current approval state.
create or replace function public.ps05_verify_vehicle_qr(p_token text)
returns table(vehicle_number text, vehicle_type text, driver_status text, vehicle_status text, qr_valid boolean)
language plpgsql stable security definer set search_path = public, extensions
as $$
begin
  if p_token is null or length(p_token) <> 64 or p_token !~ '^[0-9a-fA-F]+$' then
    return query select null::text,null::text,null::text,null::text,false;
    return;
  end if;
  return query
  select v.vehicle_number,v.vehicle_type,dp.verification_status,v.status,true
  from public.vehicle_qr_tokens q
  join public.vehicles v on v.id=q.vehicle_id
  join public.driver_profiles dp on dp.id=v.driver_profile_id
  where q.token_hash=encode(digest(lower(p_token),'sha256'),'hex')
    and q.active=true and dp.verification_status='VERIFIED' and v.status='APPROVED';
  if not found then
    return query select null::text,null::text,null::text,null::text,false;
  end if;
end;
$$;

create or replace function public.ps05_record_inspection(
  p_vehicle_id uuid,p_result text,p_violation_type text default null,
  p_notes text default null,p_fine_amount integer default 0
) returns public.ps05_inspection_records
language plpgsql security definer set search_path = public
as $$
declare v_vehicle public.vehicles%rowtype; v_driver public.driver_profiles%rowtype; v_record public.ps05_inspection_records%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only authenticated police/admin can record an inspection.';
  end if;
  if p_result not in ('PASSED','WARNING','VIOLATION') then raise exception 'Invalid inspection result.'; end if;
  if p_fine_amount is null or p_fine_amount<0 then raise exception 'Fine amount must be zero or greater.'; end if;
  if p_result='VIOLATION' and nullif(trim(coalesce(p_violation_type,'')),'') is null then
    raise exception 'Violation type is required for a violation record.';
  end if;
  select * into v_vehicle from public.vehicles where id=p_vehicle_id for update;
  if not found then raise exception 'Vehicle not found.'; end if;
  select * into v_driver from public.driver_profiles where id=v_vehicle.driver_profile_id;
  insert into public.ps05_inspection_records(vehicle_id,driver_profile_id,officer_user_id,result,violation_type,notes,fine_amount)
  values(v_vehicle.id,v_driver.id,auth.uid(),p_result,nullif(trim(coalesce(p_violation_type,'')),''),nullif(trim(coalesce(p_notes,'')),''),p_fine_amount)
  returning * into v_record;
  return v_record;
end;
$$;

revoke all on function public.ps05_issue_vehicle_qr(uuid) from public, anon;
revoke all on function public.ps05_verify_vehicle_qr(text) from public;
revoke all on function public.ps05_record_inspection(uuid,text,text,text,integer) from public, anon;
grant execute on function public.ps05_issue_vehicle_qr(uuid) to authenticated;
grant execute on function public.ps05_verify_vehicle_qr(text) to anon, authenticated;
grant execute on function public.ps05_record_inspection(uuid,text,text,text,integer) to authenticated;

-- Registry and inspection records are RPC-only for clients; SECURITY DEFINER RPCs are the controlled write path.
revoke insert, update, delete on public.vehicle_qr_tokens from anon, authenticated;
revoke insert, update, delete on public.ps05_inspection_records from anon, authenticated;

commit;
