-- NewAuto / PS-05 Stage 3: trusted driver, vehicle, document and night-permit review RPCs
-- ADDITIVE ONLY. Requires Stage 1 identity_roles, ride_portal_migration, Stage 2 vehicle_documents.
-- Review state changes are performed through these SECURITY DEFINER functions, not direct client writes.
-- Add the permit summary fields referenced by the review RPC; the base ride portal schema omits them.

alter table public.driver_profiles
  add column if not exists night_permit_status text not null default 'NOT_APPLIED',
  add column if not exists night_permit_valid_until date;


begin;

create or replace function public.ps05_review_driver(
  p_driver_profile_id uuid,
  p_decision text,
  p_remarks text default null
) returns public.driver_profiles
language plpgsql
security definer
set search_path = public
as $$
declare v_driver public.driver_profiles%rowtype; v_vehicle public.vehicles%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only an authenticated police officer or admin can review drivers.';
  end if;
  if p_decision not in ('VERIFIED','REJECTED','SUSPENDED') then
    raise exception 'Invalid driver review decision.';
  end if;
  select * into v_driver from public.driver_profiles where id=p_driver_profile_id for update;
  if not found then raise exception 'Driver registration not found.'; end if;
  if p_decision='VERIFIED' and (v_driver.license_valid_until < current_date or v_driver.insurance_valid_until < current_date) then
    raise exception 'Cannot approve a driver with expired license or insurance.';
  end if;
  update public.driver_profiles
  set verification_status=p_decision,
      verification_remarks=nullif(trim(coalesce(p_remarks,'')),''),
      verified_by=auth.uid(), verified_at=now(),
      online=false, available=false, updated_at=now()
  where id=p_driver_profile_id returning * into v_driver;
  update public.vehicles
  set status=case when p_decision='VERIFIED' then 'PENDING' else p_decision end,
      reviewed_by=auth.uid(), reviewed_at=now(),
      review_remarks=nullif(trim(coalesce(p_remarks,'')),''),
      updated_at=now()
  where driver_profile_id=p_driver_profile_id returning * into v_vehicle;
  insert into public.driver_review_events(driver_profile_id,vehicle_id,actor_user_id,event_type,remarks)
  values(v_driver.id,v_vehicle.id,auth.uid(),
    case p_decision when 'VERIFIED' then 'DRIVER_APPROVED' when 'REJECTED' then 'DRIVER_REJECTED' else 'DRIVER_SUSPENDED' end,
    nullif(trim(coalesce(p_remarks,'')),''));
  return v_driver;
end;
$$;

create or replace function public.ps05_review_vehicle(
  p_vehicle_id uuid,
  p_decision text,
  p_remarks text default null
) returns public.vehicles
language plpgsql
security definer
set search_path = public
as $$
declare v_vehicle public.vehicles%rowtype; v_driver public.driver_profiles%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only an authenticated police officer or admin can review vehicles.';
  end if;
  if p_decision not in ('APPROVED','REJECTED','SUSPENDED') then
    raise exception 'Invalid vehicle review decision.';
  end if;
  select * into v_vehicle from public.vehicles where id=p_vehicle_id for update;
  if not found then raise exception 'Vehicle record not found.'; end if;
  select * into v_driver from public.driver_profiles where id=v_vehicle.driver_profile_id for update;
  if p_decision='APPROVED' and (v_driver.verification_status<>'VERIFIED' or v_driver.license_valid_until<current_date or v_driver.insurance_valid_until<current_date) then
    raise exception 'Driver must be verified and license/insurance valid before vehicle approval.';
  end if;
  update public.vehicles set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),
    review_remarks=nullif(trim(coalesce(p_remarks,'')),''),
    updated_at=now() where id=p_vehicle_id returning * into v_vehicle;
  update public.driver_profiles set vehicle_status=p_decision,
    online=false,available=false,updated_at=now() where id=v_driver.id;
  insert into public.driver_review_events(driver_profile_id,vehicle_id,actor_user_id,event_type,remarks)
  values(v_driver.id,v_vehicle.id,auth.uid(),
    case p_decision when 'APPROVED' then 'VEHICLE_APPROVED' when 'REJECTED' then 'VEHICLE_REJECTED' else 'VEHICLE_SUSPENDED' end,
    nullif(trim(coalesce(p_remarks,'')),''));
  return v_vehicle;
end;
$$;

create or replace function public.ps05_review_driver_document(
  p_document_id uuid,
  p_decision text,
  p_remarks text default null
) returns public.driver_documents
language plpgsql
security definer
set search_path = public
as $$
declare v_doc public.driver_documents%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only an authenticated police officer or admin can review documents.';
  end if;
  if p_decision not in ('APPROVED','REJECTED') then
    raise exception 'Document decision must be APPROVED or REJECTED.';
  end if;
  select * into v_doc from public.driver_documents where id=p_document_id for update;
  if not found then raise exception 'Document record not found.'; end if;
  if p_decision='APPROVED' and v_doc.valid_until is not null and v_doc.valid_until<current_date then
    raise exception 'Expired documents cannot be approved.';
  end if;
  update public.driver_documents set status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),
    review_remarks=nullif(trim(coalesce(p_remarks,'')),'')
  where id=p_document_id returning * into v_doc;
  insert into public.driver_review_events(driver_profile_id,vehicle_id,actor_user_id,event_type,remarks)
  values(v_doc.driver_profile_id,v_doc.vehicle_id,auth.uid(),
    case p_decision when 'APPROVED' then 'DOCUMENT_APPROVED' else 'DOCUMENT_REJECTED' end,
    coalesce(v_doc.document_type||': ','')||nullif(trim(coalesce(p_remarks,'')),''));
  return v_doc;
end;
$$;

create or replace function public.ps05_review_night_permit(
  p_permit_id uuid,
  p_decision text,
  p_remarks text default null
) returns public.night_permits
language plpgsql
security definer
set search_path = public
as $$
declare v_permit public.night_permits%rowtype; v_driver public.driver_profiles%rowtype;
begin
  if auth.uid() is null or not (public.ps05_has_role('police') or public.ps05_has_role('admin')) then
    raise exception 'Only an authenticated police officer or admin can review night permits.';
  end if;
  if p_decision not in ('APPROVED','REJECTED','REVOKED') then
    raise exception 'Invalid night permit decision.';
  end if;
  select * into v_permit from public.night_permits where id=p_permit_id for update;
  if not found then raise exception 'Night permit application not found.'; end if;
  select * into v_driver from public.driver_profiles where id=v_permit.driver_id for update;
  if p_decision='APPROVED' and (v_driver.verification_status<>'VERIFIED' or v_driver.vehicle_status<>'APPROVED' or v_permit.requested_valid_until<current_date) then
    raise exception 'Driver and vehicle must be approved and permit validity must be current.';
  end if;
  update public.night_permits set status=p_decision,officer_remarks=nullif(trim(coalesce(p_remarks,'')),''),
    reviewed_by=auth.uid(),reviewed_at=now()
  where id=p_permit_id returning * into v_permit;
  update public.driver_profiles set night_permit_status=p_decision,
    night_permit_valid_until=case when p_decision='APPROVED' then v_permit.requested_valid_until else null end,
    updated_at=now() where id=v_driver.id;
  insert into public.driver_review_events(driver_profile_id,vehicle_id,actor_user_id,event_type,remarks)
  select v_driver.id,v.id,auth.uid(),'REMARK_ADDED',
    'Night permit '||p_decision||' for '||v_permit.vehicle_number||coalesce(': '||nullif(trim(coalesce(p_remarks,'')),''),'')
  from public.vehicles v where v.driver_profile_id=v_driver.id;
  return v_permit;
end;
$$;

revoke all on function public.ps05_review_driver(uuid,text,text) from public, anon;
revoke all on function public.ps05_review_vehicle(uuid,text,text) from public, anon;
revoke all on function public.ps05_review_driver_document(uuid,text,text) from public, anon;
revoke all on function public.ps05_review_night_permit(uuid,text,text) from public, anon;
grant execute on function public.ps05_review_driver(uuid,text,text) to authenticated;
grant execute on function public.ps05_review_vehicle(uuid,text,text) to authenticated;
grant execute on function public.ps05_review_driver_document(uuid,text,text) to authenticated;
grant execute on function public.ps05_review_night_permit(uuid,text,text) to authenticated;

-- Prevent direct authenticated writes to review-controlled tables; trusted RPCs run as function owner.
revoke insert, update, delete on public.vehicles from anon, authenticated;
revoke insert, update, delete on public.driver_documents from anon, authenticated;
revoke insert, update, delete on public.night_permits from anon, authenticated;
-- Preserve the existing RLS-protected pending registration INSERT policy for drivers.
-- Only police-controlled UPDATE and DELETE are revoked from direct clients.
revoke update, delete on public.driver_profiles from anon, authenticated;

commit;
