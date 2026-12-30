-- NewAuto / PS-05 Stage 4: opaque QR verification + tamper-resistant police inspection records
-- ADDITIVE ONLY. Requires Stage 1 identity_roles, ride_portal_migration, Stage 2 vehicle_documents, Stage 3 police_review_rpcs.
-- This does not modify legacy public.inspections or the existing QR demo UI.
-- Apply to a disposable/local Supabase project first; do not run on hosted production without review/backup.

begin;

create table if not exists public.vehicle_qr_tokens (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null unique references public.vehicles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  active boolean not null default true,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint vehicle_qr_token_revocation check (
    (active = true and revoked_at is null) or (active = false and revoked_at is not null)
  )
);

create index if not exists vehicle_qr_tokens_active_idx
  on public.vehicle_qr_tokens(token) where active = true;

create table if not exists public.police_inspection_records (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id),
  driver_profile_id uuid not null references public.driver_profiles(id),
  officer_user_id uuid not null references auth.users(id),
  inspection_result text not null check (inspection_result in ('PASSED','WARNING','VIOLATION')),
  violation_type text,
  notes text,
  fine_amount integer not null default 0 check (fine_amount >= 0),
  inspected_at timestamptz not null default now(),
  source text not null default 'POLICE_RPC' check (source in ('POLICE_RPC','MIGRATED_LEGACY')),
  created_at timestamptz not null default now(),
  constraint inspection_violation_details check (
    inspection_result <> 'VIOLATION' or nullif(trim(coalesce(violation_type,'')),'') is not null
  )
);

create index if not exists police_inspection_vehicle_time_idx
  on public.police_inspection_records(vehicle_id, inspected_at desc);
create index if not exists police_inspection_officer_time_idx
  on public.police_inspection_records(officer_user_id, inspected_at desc);

alter table public.vehicle_qr_tokens enable row level security;
alter table public.police_inspection_records enable row level security;

drop policy if exists "Driver police admin read QR metadata" on public.vehicle_qr_tokens;
create policy "Driver police admin read QR metadata" on public.vehicle_qr_tokens
for select to authenticated
using (
  vehicle_id in (select v.id from public.vehicles v join public.driver_profiles d on d.id=v.driver_profile_id where d.user_id=auth.uid())
  or public.ps05_has_role('police') or public.ps05_has_role('admin')
);

drop policy if exists "Police admin read inspections" on public.police_inspection_records;
create policy "Police admin read inspections" on public.police_inspection_records
for select to authenticated
using (public.ps05_has_role('police') or public.ps05_has_role('admin'));

revoke all on public.vehicle_qr_tokens from anon, authenticated;
revoke all on public.police_inspection_records from anon, authenticated;
grant select on public.vehicle_qr_tokens to authenticated;
grant select on public.police_inspection_records to authenticated;

-- Trusted issue/rotate: only police/admin can create or renew a vehicle's QR token.
create or replace function public.ps05_issue_vehicle_qr(p_vehicle_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
declare v_token uuid;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only authenticated police/admin can issue vehicle QR tokens.';
  end if;
  if not exists(select 1 from public.vehicles where id=p_vehicle_id) then
    raise exception 'Vehicle not found.';
  end if;
  update public.vehicle_qr_tokens set active=false, revoked_at=now()
  where vehicle_id=p_vehicle_id and active=true;
  insert into public.vehicle_qr_tokens(vehicle_id,token,active,issued_by)
  values(p_vehicle_id,gen_random_uuid(),true,auth.uid())
  returning token into v_token;
  return v_token;
end;
$$;

-- Public/anonymous QR lookup returns only non-sensitive verification fields.
create or replace function public.ps05_verify_vehicle_qr(p_token uuid)
returns table (
  vehicle_number text,
  vehicle_type text,
  driver_verification_status text,
  vehicle_approval_status text,
  qr_status text
) language sql stable security definer set search_path=public
as $$
  select v.vehicle_number, v.vehicle_type, d.verification_status, v.status,
    case when t.active and d.verification_status='VERIFIED' and v.status='APPROVED'
      then 'VALID' else 'NOT_VALID_FOR_SERVICE' end
  from public.vehicle_qr_tokens t
  join public.vehicles v on v.id=t.vehicle_id
  join public.driver_profiles d on d.id=v.driver_profile_id
  where t.token=p_token and t.active=true
  limit 1;
$$;

-- Immutable police inspection entry. No client-supplied officer identity; auth.uid() is recorded.
create or replace function public.ps05_record_vehicle_inspection(
  p_vehicle_id uuid,
  p_result text,
  p_violation_type text default null,
  p_notes text default null,
  p_fine_amount integer default 0
) returns public.police_inspection_records
language plpgsql security definer set search_path=public
as $$
declare v_vehicle public.vehicles%rowtype; v_driver public.driver_profiles%rowtype; v_record public.police_inspection_records%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only authenticated police/admin can record an inspection.';
  end if;
  if p_result not in ('PASSED','WARNING','VIOLATION') then
    raise exception 'Invalid inspection result.';
  end if;
  if coalesce(p_fine_amount,0)<0 then
    raise exception 'Fine amount cannot be negative.';
  end if;
  if p_result='VIOLATION' and nullif(trim(coalesce(p_violation_type,'')),'') is null then
    raise exception 'Violation type is required for a violation result.';
  end if;
  select * into v_vehicle from public.vehicles where id=p_vehicle_id;
  if not found then raise exception 'Vehicle not found.'; end if;
  select * into v_driver from public.driver_profiles where id=v_vehicle.driver_profile_id;
  insert into public.police_inspection_records(vehicle_id,driver_profile_id,officer_user_id,inspection_result,violation_type,notes,fine_amount)
  values(v_vehicle.id,v_driver.id,auth.uid(),p_result,nullif(trim(coalesce(p_violation_type,'')),''),
    nullif(trim(coalesce(p_notes,'')),''),coalesce(p_fine_amount,0))
  returning * into v_record;
  return v_record;
end;
$$;

revoke all on function public.ps05_issue_vehicle_qr(uuid) from public, anon;
revoke all on function public.ps05_record_vehicle_inspection(uuid,text,text,text,integer) from public, anon;
grant execute on function public.ps05_issue_vehicle_qr(uuid) to authenticated;
grant execute on function public.ps05_record_vehicle_inspection(uuid,text,text,text,integer) to authenticated;
grant execute on function public.ps05_verify_vehicle_qr(uuid) to anon, authenticated;

commit;
