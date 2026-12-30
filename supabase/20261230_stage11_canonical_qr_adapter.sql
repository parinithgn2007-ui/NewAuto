-- NewAuto / PS-05 Stage 11: canonicalize secure QR adapter contract
-- Use this migration as the single canonical Stage 4 QR/inspection implementation.
-- It upgrades the UUID-token variant to hashed opaque tokens and keeps adapter-compatible
-- inspection table/function names. Apply only on a disposable Supabase project after Stages 1-3.

begin;

-- The previous UUID-token Stage 4 created one token row per vehicle. Preserve inspection
-- history and registry metadata, but replace the token contract with token_hash/version.
alter table public.vehicle_qr_tokens
  add column if not exists token_hash text,
  add column if not exists token_version integer not null default 1;

-- Hash the existing UUID tokens before removing the old raw-token column. Old QR payloads
-- become invalid after this upgrade; issue fresh QR codes after migration.
-- Stage 4 existed in two incompatible forms: one stored UUID token, the other
-- already stored token_hash. Only hash the legacy raw-token column when present.
do $migration$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='vehicle_qr_tokens' and column_name='token'
  ) then
    execute $sql$
      update public.vehicle_qr_tokens
      set token_hash=encode(digest(token::text,'sha256'),'hex')
      where token_hash is null
    $sql$;
  end if;
end
$migration$;

alter table public.vehicle_qr_tokens alter column token_hash set not null;
create unique index if not exists vehicle_qr_tokens_token_hash_unique
  on public.vehicle_qr_tokens(token_hash);
create unique index if not exists vehicle_qr_tokens_vehicle_version_unique
  on public.vehicle_qr_tokens(vehicle_id,token_version);

-- Dropping the raw token is safe only after its hash has been populated.
alter table public.vehicle_qr_tokens drop column if exists token;

-- Keep the adapter's inspection table name and normalize the older alternate table if it exists.
create table if not exists public.police_inspection_records (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  driver_profile_id uuid not null references public.driver_profiles(id) on delete restrict,
  officer_user_id uuid not null references auth.users(id) on delete restrict,
  inspection_result text not null check (inspection_result in ('PASSED','WARNING','VIOLATION')),
  violation_type text,
  notes text,
  fine_amount integer not null default 0 check (fine_amount>=0),
  inspected_at timestamptz not null default now(),
  source text not null default 'POLICE_RPC' check (source in ('POLICE_RPC','MIGRATED_LEGACY')),
  created_at timestamptz not null default now(),
  check (inspection_result<>'VIOLATION' or nullif(trim(coalesce(violation_type,'')),'') is not null)
);

alter table public.police_inspection_records enable row level security;
drop policy if exists "Police admin read inspections" on public.police_inspection_records;
drop policy if exists "Police admin read inspection records" on public.police_inspection_records;
create policy "Police admin read secure inspection history" on public.police_inspection_records
for select to authenticated using (public.ps05_has_role('police') or public.ps05_has_role('admin'));
revoke insert,update,delete on public.police_inspection_records from anon,authenticated;
grant select on public.police_inspection_records to authenticated;

-- Recreate the RPC contract used by src/lib/securePs05Service.js.
create or replace function public.ps05_verify_vehicle_qr(p_token uuid)
returns table(vehicle_number text,vehicle_type text,driver_verification_status text,vehicle_approval_status text,qr_status text)
language plpgsql stable security definer set search_path=public,extensions
as $$
begin
  return query
  select v.vehicle_number,v.vehicle_type,d.verification_status,v.status,
    case when q.active and d.verification_status='VERIFIED' and v.status='APPROVED'
      then 'VALID' else 'NOT_VALID_FOR_SERVICE' end
  from public.vehicle_qr_tokens q
  join public.vehicles v on v.id=q.vehicle_id
  join public.driver_profiles d on d.id=v.driver_profile_id
  where q.token_hash=encode(digest(p_token::text,'sha256'),'hex') and q.active=true
  limit 1;
  if not found then
    return query select null::text,null::text,null::text,null::text,'NOT_VALID_FOR_SERVICE'::text;
  end if;
end;
$$;

create or replace function public.ps05_issue_vehicle_qr(p_vehicle_id uuid)
returns uuid language plpgsql security definer set search_path=public,extensions
as $$
declare v_vehicle public.vehicles%rowtype; v_token uuid; v_version integer;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only police/admin can issue or rotate vehicle QR tokens.';
  end if;
  select * into v_vehicle from public.vehicles where id=p_vehicle_id for update;
  if not found then raise exception 'Vehicle not found.'; end if;
  update public.vehicle_qr_tokens set active=false,revoked_at=now()
  where vehicle_id=p_vehicle_id and active=true;
  select coalesce(max(token_version),0)+1 into v_version from public.vehicle_qr_tokens where vehicle_id=p_vehicle_id;
  v_token:=gen_random_uuid();
  insert into public.vehicle_qr_tokens(vehicle_id,token_hash,token_version,active,issued_by)
  values(p_vehicle_id,encode(digest(v_token::text,'sha256'),'hex'),v_version,true,auth.uid());
  return v_token;
end;
$$;

create or replace function public.ps05_record_vehicle_inspection(
  p_vehicle_id uuid,p_result text,p_violation_type text default null,p_notes text default null,p_fine_amount integer default 0
) returns public.police_inspection_records
language plpgsql security definer set search_path=public
as $$
declare v_vehicle public.vehicles%rowtype; v_driver public.driver_profiles%rowtype; v_record public.police_inspection_records%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only authenticated police/admin can record an inspection.';
  end if;
  if p_result not in ('PASSED','WARNING','VIOLATION') or p_fine_amount is null or p_fine_amount<0 then
    raise exception 'Invalid inspection result or fine amount.';
  end if;
  if p_result='VIOLATION' and nullif(trim(coalesce(p_violation_type,'')),'') is null then
    raise exception 'Violation type is required.';
  end if;
  select * into v_vehicle from public.vehicles where id=p_vehicle_id;
  if not found then raise exception 'Vehicle not found.'; end if;
  select * into v_driver from public.driver_profiles where id=v_vehicle.driver_profile_id;
  insert into public.police_inspection_records(vehicle_id,driver_profile_id,officer_user_id,inspection_result,violation_type,notes,fine_amount)
  values(v_vehicle.id,v_driver.id,auth.uid(),p_result,nullif(trim(coalesce(p_violation_type,'')),''),nullif(trim(coalesce(p_notes,'')),''),p_fine_amount)
  returning * into v_record;
  return v_record;
end;
$$;

revoke all on function public.ps05_issue_vehicle_qr(uuid) from public,anon;
revoke all on function public.ps05_verify_vehicle_qr(uuid) from public;
revoke all on function public.ps05_record_vehicle_inspection(uuid,text,text,text,integer) from public,anon;
grant execute on function public.ps05_issue_vehicle_qr(uuid) to authenticated;
grant execute on function public.ps05_verify_vehicle_qr(uuid) to anon,authenticated;
grant execute on function public.ps05_record_vehicle_inspection(uuid,text,text,text,integer) to authenticated;

commit;
