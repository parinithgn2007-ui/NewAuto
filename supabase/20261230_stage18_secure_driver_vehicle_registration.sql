-- NewAuto / PS-05 Stage 18: controlled driver registration RPC + private document metadata insert grant
-- Requires Stages 1–3, 7–13 and document storage Stage 16.
-- Driver registration is server-owned and updates driver profile + pending vehicle atomically.
-- The document metadata INSERT grant is still constrained by Stage 16's owner-only RLS policy.

begin;

create or replace function public.ps05_submit_driver_vehicle(
  p_address text,
  p_license_number text,
  p_license_valid_until date,
  p_vehicle_number text,
  p_vehicle_type text,
  p_rc_number text,
  p_insurance_valid_until date
) returns public.vehicles
language plpgsql
security definer
set search_path=public
as $$
declare
  v_driver public.driver_profiles%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_plate text;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then
    raise exception 'Authenticated driver role required.';
  end if;
  v_plate := upper(trim(coalesce(p_vehicle_number,'')));
  if v_plate='' or nullif(trim(coalesce(p_address,'')),'') is null
     or nullif(trim(coalesce(p_license_number,'')),'') is null
     or nullif(trim(coalesce(p_rc_number,'')),'') is null
     or p_license_valid_until is null or p_insurance_valid_until is null then
    raise exception 'Address, vehicle registration, licence, RC and expiry dates are required.';
  end if;
  if p_license_valid_until<current_date or p_insurance_valid_until<current_date then
    raise exception 'Licence and insurance expiry dates must be current.';
  end if;
  select * into v_driver from public.driver_profiles where user_id=auth.uid() for update;
  if not found then raise exception 'Save driver profile before vehicle registration.'; end if;
  update public.driver_profiles set
    address=trim(p_address), license_number=trim(p_license_number),
    license_valid_until=p_license_valid_until, vehicle_number=v_plate,
    vehicle_type=coalesce(nullif(trim(p_vehicle_type),''),'Auto Rickshaw'),
    rc_number=trim(p_rc_number), insurance_valid_until=p_insurance_valid_until,
    verification_status='PENDING_VERIFICATION', vehicle_status='PENDING',
    online=false,available=false,updated_at=now()
  where id=v_driver.id returning * into v_driver;
  insert into public.vehicles(driver_profile_id,vehicle_number,vehicle_type,rc_number,status)
  values(v_driver.id,v_plate,coalesce(nullif(trim(p_vehicle_type),''),'Auto Rickshaw'),trim(p_rc_number),'PENDING')
  on conflict(driver_profile_id) do update set vehicle_number=excluded.vehicle_number,
    vehicle_type=excluded.vehicle_type,rc_number=excluded.rc_number,status='PENDING',
    reviewed_by=null,reviewed_at=null,review_remarks=null,updated_at=now()
  returning * into v_vehicle;
  return v_vehicle;
end;
$$;

revoke all on function public.ps05_submit_driver_vehicle(text,text,date,text,text,text,date) from public,anon;
grant execute on function public.ps05_submit_driver_vehicle(text,text,date,text,text,text,date) to authenticated;
grant insert on public.driver_documents to authenticated;

commit;
