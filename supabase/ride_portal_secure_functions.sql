-- PS-05 secure workflow RPCs for the ride portal.
-- Run after ride_portal_migration.sql in Supabase SQL Editor.
-- These functions are the trusted write path; browser code should call RPCs rather than
-- directly changing ride, driver approval, permit, or fare state.

create or replace function public.ps05_is_police_or_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce((auth.jwt()->'app_metadata'->>'role') in ('police','admin'), false);
$$;

alter table public.driver_profiles alter column fitness_valid_until drop not null;\nalter table public.driver_profiles add column if not exists night_permit_status text not null default 'NOT_APPLIED';
alter table public.driver_profiles add column if not exists night_permit_valid_until date;

create or replace function public.ps05_register_driver(
  p_full_name text,p_mobile text,p_address text,p_photo_path text,
  p_license_number text,p_license_valid_until date,p_vehicle_number text,p_vehicle_type text,
  p_rc_number text,p_rc_document_path text,p_insurance_document_path text,p_insurance_valid_until date,
  p_fitness_document_path text,p_fitness_valid_until date
) returns public.driver_profiles language plpgsql security definer set search_path = public
as $
declare driver public.driver_profiles%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in before driver registration.'; end if;
  if length(trim(coalesce(p_full_name,'')))<2 or length(trim(coalesce(p_mobile,'')))<10 or
     length(trim(coalesce(p_address,'')))<5 or length(trim(coalesce(p_license_number,'')))<4 or
     length(trim(coalesce(p_vehicle_number,'')))<5 or length(trim(coalesce(p_rc_number,'')))<4 then
    raise exception 'Please provide all required driver, license and vehicle details.';
  end if;
  if p_license_valid_until<current_date or p_insurance_valid_until<current_date or (p_fitness_valid_until is not null and p_fitness_valid_until<current_date) then
    raise exception 'Required license, insurance and fitness documents must be currently valid.';
  end if;
  insert into public.driver_profiles(user_id,full_name,mobile,address,photo_path,license_number,license_valid_until,
    vehicle_number,vehicle_type,rc_number,rc_document_path,insurance_document_path,insurance_valid_until,
    fitness_document_path,fitness_valid_until,verification_status,vehicle_status,online,available)
  values(auth.uid(),trim(p_full_name),trim(p_mobile),trim(p_address),p_photo_path,trim(p_license_number),p_license_valid_until,
    upper(trim(p_vehicle_number)),coalesce(nullif(trim(p_vehicle_type),''),'Auto Rickshaw'),trim(p_rc_number),
    p_rc_document_path,p_insurance_document_path,p_insurance_valid_until,p_fitness_document_path,p_fitness_valid_until,
    'PENDING_VERIFICATION','PENDING',false,false)
  returning * into driver;
  return driver;
end;
$;

create or replace function public.ps05_set_driver_availability(p_online boolean)
returns public.driver_profiles language plpgsql security definer set search_path = public
as $
declare driver public.driver_profiles%rowtype;
begin
  select * into driver from public.driver_profiles where user_id=auth.uid() for update;
  if not found then raise exception 'Driver profile not found for signed-in account.'; end if;
  if p_online then
    if driver.verification_status <> 'VERIFIED' or driver.vehicle_status <> 'APPROVED' then
      raise exception 'Police verification and vehicle approval are required before going online.';
    end if;
    if driver.license_valid_until < current_date or driver.insurance_valid_until < current_date  then
      raise exception 'One or more required documents have expired.';
    end if;
    if exists(select 1 from public.ride_requests where assigned_driver_id=driver.id and status in ('DRIVER_ACCEPTED','PASSENGER_CONFIRMATION_PENDING','CONFIRMED','DRIVER_ARRIVING','IN_PROGRESS')) then
      raise exception 'Driver has an active ride and cannot go online for new requests.';
    end if;
  end if;
  update public.driver_profiles set online=p_online,available=p_online,updated_at=now() where id=driver.id returning * into driver;
  return driver;
end;
$;

create or replace function public.ps05_calculate_fare(p_distance_km numeric, p_at timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare cfg public.fare_config%rowtype; night boolean; base numeric; included numeric; rate numeric; extra_km numeric; extra numeric; total numeric;
begin
  if p_distance_km is null or p_distance_km <= 0 then raise exception 'Distance must be greater than zero.'; end if;
  select * into cfg from public.fare_config where active = true order by updated_at desc limit 1;
  if not found then raise exception 'No active fare configuration.'; end if;
  if p_distance_km > cfg.max_trip_km then raise exception 'Trip exceeds the configured distance limit of % km.', cfg.max_trip_km; end if;
  night := (p_at at time zone 'Asia/Kolkata')::time >= cfg.night_start or (p_at at time zone 'Asia/Kolkata')::time < cfg.night_end;
  base := case when night then cfg.night_base else cfg.daytime_base end;
  included := case when night then cfg.night_included_km else cfg.daytime_included_km end;
  rate := case when night then cfg.night_per_km else cfg.daytime_per_km end;
  extra_km := greatest(0, p_distance_km - included);
  extra := ceil(extra_km * rate);
  total := base + extra;
  return jsonb_build_object('distanceKm',round(p_distance_km,2),'isNight',night,
    'farePeriod',case when night then 'Nighttime' else 'Daytime' end,
    'baseFare',base,'includedKm',included,'extraKm',round(extra_km,2),
    'perKmRate',rate,'extraFare',extra,'totalFare',total,'currency','INR');
end;
$$;

-- Passenger creates a request and the database creates offers for verified, online,
-- available drivers within a 10 km straight-line pickup radius. Client supplies a
-- route-engine distance; production should replace it with a validated route API result.
create or replace function public.ps05_create_ride(
  p_passenger_name text, p_passenger_phone text,
  p_pickup_label text, p_pickup_lat double precision, p_pickup_lng double precision,
  p_destination_label text, p_destination_lat double precision, p_destination_lng double precision,
  p_distance_km numeric
) returns uuid language plpgsql security definer set search_path = public
as $$
declare v_ride_id uuid; fare jsonb; d record;
begin
  if auth.uid() is null then raise exception 'Sign in as a passenger to request a ride.'; end if;
  if length(trim(coalesce(p_passenger_name,''))) < 2 or length(trim(coalesce(p_pickup_label,''))) < 2 or length(trim(coalesce(p_destination_label,''))) < 2 then
    raise exception 'Passenger name, pickup and destination are required.';
  end if;
  if p_pickup_lat not between -90 and 90 or p_destination_lat not between -90 and 90 or
     p_pickup_lng not between -180 and 180 or p_destination_lng not between -180 and 180 then
    raise exception 'Pickup and destination coordinates are invalid.';
  end if;
  fare := public.ps05_calculate_fare(p_distance_km, now());
  insert into public.ride_requests(passenger_user_id,passenger_name,passenger_phone,pickup_label,pickup_lat,pickup_lng,
    destination_label,destination_lat,destination_lng,distance_km,fare_breakdown,estimated_fare,status)
  values(auth.uid(),trim(p_passenger_name),trim(p_passenger_phone),trim(p_pickup_label),p_pickup_lat,p_pickup_lng,
    trim(p_destination_label),p_destination_lat,p_destination_lng,p_distance_km,fare,(fare->>'totalFare')::numeric,'OFFERED_TO_DRIVER')
  returning id into v_ride_id;
  for d in
    select id from public.driver_profiles
    where online and available and verification_status='VERIFIED' and vehicle_status='APPROVED'
      and license_valid_until >= current_date and insurance_valid_until >= current_date 
      and latitude is not null and longitude is not null
      and 6371 * 2 * asin(sqrt(
        power(sin(radians(latitude-p_pickup_lat)/2),2) +
        cos(radians(p_pickup_lat))*cos(radians(latitude))*power(sin(radians(longitude-p_pickup_lng)/2),2)
      )) <= 10
    order by 6371 * 2 * asin(sqrt(
        power(sin(radians(latitude-p_pickup_lat)/2),2) +
        cos(radians(p_pickup_lat))*cos(radians(latitude))*power(sin(radians(longitude-p_pickup_lng)/2),2)
      )) asc
    limit 5
  loop
    insert into public.ride_offers(ride_id,driver_id) values(v_ride_id,d.id) on conflict(ride_id,driver_id) do nothing;
  end loop;
  if not exists(select 1 from public.ride_offers where ride_offers.ride_id=v_ride_id) then
    update public.ride_requests set status='EXPIRED' where id=v_ride_id;
    raise exception 'No verified online drivers found within 10 km.';
  end if;
  return v_ride_id;
end;
$$;

create or replace function public.ps05_driver_respond(p_ride_id uuid, p_accept boolean)
returns public.ride_requests language plpgsql security definer set search_path = public
as $$
declare driver public.driver_profiles%rowtype; ride public.ride_requests%rowtype; offer public.ride_offers%rowtype;
begin
  select * into driver from public.driver_profiles where user_id=auth.uid() for update;
  if not found then raise exception 'Driver profile not found for signed-in account.'; end if;
  select * into ride from public.ride_requests where id=p_ride_id for update;
  if not found or ride.expires_at <= now() then raise exception 'Ride offer not found or expired.'; end if;
  select * into offer from public.ride_offers where ride_id=p_ride_id and driver_id=driver.id for update;
  if not found or offer.status <> 'OFFERED' then raise exception 'This ride was not offered to you or was already answered.'; end if;
  if driver.verification_status <> 'VERIFIED' or driver.vehicle_status <> 'APPROVED' then raise exception 'Driver and vehicle must be police-approved.'; end if;
  if not driver.online or not driver.available then raise exception 'Driver is offline or busy.'; end if;
  if driver.license_valid_until < current_date or driver.insurance_valid_until < current_date or driver.fitness_valid_until < current_date then raise exception 'One or more driver/vehicle documents have expired.'; end if;
  if (ride.created_at at time zone 'Asia/Kolkata')::time >= time '22:00' or (ride.created_at at time zone 'Asia/Kolkata')::time < time '06:00' then
    if not exists(select 1 from public.night_permits np where np.driver_id=driver.id and np.vehicle_number=driver.vehicle_number and np.status='APPROVED' and np.requested_valid_until >= current_date) then
      raise exception 'A valid police-approved night permit is required after 10 PM.';
    end if;
  end if;
  if p_accept then
    if exists(select 1 from public.ride_requests where assigned_driver_id=driver.id and status in ('DRIVER_ACCEPTED','PASSENGER_CONFIRMATION_PENDING','CONFIRMED','DRIVER_ARRIVING','IN_PROGRESS')) then
      raise exception 'Driver already has an active ride.';
    end if;
    update public.ride_offers set status='ACCEPTED',responded_at=now() where id=offer.id;
    update public.ride_requests set status='PASSENGER_CONFIRMATION_PENDING',assigned_driver_id=driver.id,updated_at=now() where id=ride.id returning * into ride;
    update public.driver_profiles set available=false,updated_at=now() where id=driver.id;
  else
    update public.ride_offers set status='REJECTED',responded_at=now() where id=offer.id;
    update public.ride_requests set updated_at=now() where id=ride.id returning * into ride;
  end if;
  return ride;
end;
$$;

create or replace function public.ps05_passenger_respond(p_ride_id uuid, p_confirm boolean)
returns public.ride_requests language plpgsql security definer set search_path = public
as $$
declare ride public.ride_requests%rowtype; v_driver_id uuid;
begin
  select * into ride from public.ride_requests where id=p_ride_id and passenger_user_id=auth.uid() for update;
  if not found or ride.status <> 'PASSENGER_CONFIRMATION_PENDING' then raise exception 'No driver offer is waiting for your confirmation.'; end if;
  driver_id := ride.assigned_driver_id;
  if p_confirm then
    update public.ride_requests set status='CONFIRMED',updated_at=now() where id=ride.id returning * into ride;
  else
    update public.ride_requests set status='REJECTED',assigned_driver_id=null,updated_at=now() where id=ride.id returning * into ride;
    update public.ride_offers set status='PASSENGER_DECLINED' where ride_id=ride.id and driver_id=v_driver_id;
    update public.driver_profiles set available=online,updated_at=now() where id=driver_id;
  end if;
  return ride;
end;
$$;

create or replace function public.ps05_driver_ride_transition(p_ride_id uuid, p_next_status text)
returns public.ride_requests language plpgsql security definer set search_path = public
as $$
declare ride public.ride_requests%rowtype; driver_id uuid;
begin
  select dp.id into v_driver_id from public.driver_profiles dp where dp.user_id=auth.uid();
  select * into ride from public.ride_requests where id=p_ride_id and assigned_driver_id=v_driver_id for update;
  if not found then raise exception 'Ride is not assigned to your driver profile.'; end if;
  if not ((ride.status='CONFIRMED' and p_next_status in ('DRIVER_ARRIVING','CANCELLED_BY_DRIVER')) or
          (ride.status='DRIVER_ARRIVING' and p_next_status in ('IN_PROGRESS','CANCELLED_BY_DRIVER')) or
          (ride.status='IN_PROGRESS' and p_next_status='COMPLETED')) then
    raise exception 'Invalid ride status transition from % to %.',ride.status,p_next_status;
  end if;
  update public.ride_requests set status=p_next_status,updated_at=now() where id=ride.id returning * into ride;
  if p_next_status in ('COMPLETED','CANCELLED_BY_DRIVER') then update public.driver_profiles set available=online,updated_at=now() where id=v_driver_id; end if;
  return ride;
end;
$$;

create or replace function public.ps05_apply_night_permit(p_valid_until date)
returns uuid language plpgsql security definer set search_path = public
as $$
declare driver public.driver_profiles%rowtype; permit_id uuid;
begin
  select * into driver from public.driver_profiles where user_id=auth.uid();
  if not found then raise exception 'Driver profile required to apply for night permit.'; end if;
  if driver.verification_status <> 'VERIFIED' or driver.vehicle_status <> 'APPROVED' then raise exception 'Driver and vehicle must be verified before permit application.'; end if;
  if p_valid_until <= current_date then raise exception 'Permit validity must end in the future.'; end if;
  insert into public.night_permits(driver_id,vehicle_number,requested_valid_until,status)
    values(driver.id,driver.vehicle_number,p_valid_until,'PENDING') returning id into permit_id;
  update public.driver_profiles set night_permit_status='PENDING',updated_at=now() where id=driver.id;
  return permit_id;
end;
$$;

create or replace function public.ps05_review_night_permit(p_permit_id uuid,p_approve boolean,p_valid_until date,p_remarks text)
returns public.night_permits language plpgsql security definer set search_path = public
as $$
declare permit public.night_permits%rowtype;
begin
  if not public.ps05_is_police_or_admin() then raise exception 'Police/admin authorization required.'; end if;
  select * into permit from public.night_permits where id=p_permit_id for update;
  if not found or permit.status <> 'PENDING' then raise exception 'Pending permit request not found.'; end if;
  update public.night_permits set status=case when p_approve then 'APPROVED' else 'REJECTED' end,
    requested_valid_until=case when p_approve then coalesce(p_valid_until,requested_valid_until) else requested_valid_until end,
    officer_remarks=p_remarks,reviewed_by=auth.uid(),reviewed_at=now()
    where id=permit.id returning * into permit;
  update public.driver_profiles set night_permit_status=permit.status,
    night_permit_valid_until=case when p_approve then permit.requested_valid_until else null end,
    updated_at=now() where id=permit.driver_id;
  return permit;
end;
$$;

-- Replace broad client-side status update policies with read-only access and RPC write paths.
drop policy if exists "Assigned passenger or driver update ride" on public.ride_requests;
drop policy if exists "Driver read own ride offers" on public.ride_offers;
drop policy if exists "Police/admin manage offers" on public.ride_offers;
create policy "Driver passenger police read ride offers" on public.ride_offers
  for select to authenticated using (
    driver_id in (select id from public.driver_profiles where user_id=auth.uid())
    or ride_id in (select id from public.ride_requests where passenger_user_id=auth.uid())
    or public.ps05_is_police_or_admin()
  );
create policy "Driver passenger can read offered rides" on public.ride_requests
  for select to authenticated using (
    passenger_user_id=auth.uid()
    or assigned_driver_id in (select id from public.driver_profiles where user_id=auth.uid())
    or id in (select ro.ride_id from public.ride_offers ro join public.driver_profiles dp on dp.id=ro.driver_id where dp.user_id=auth.uid())
    or public.ps05_is_police_or_admin()
  );

-- All state-changing operations are routed through the validated functions above.
revoke all on function public.ps05_register_driver(text,text,text,text,text,date,text,text,text,text,text,date,text,date) from public;\ngrant execute on function public.ps05_register_driver(text,text,text,text,text,date,text,text,text,text,text,date,text,date) to authenticated;\nrevoke all on function public.ps05_set_driver_availability(boolean) from public;
grant execute on function public.ps05_set_driver_availability(boolean) to authenticated;
revoke all on function public.ps05_calculate_fare(numeric,timestamptz) from public;
grant execute on function public.ps05_calculate_fare(numeric,timestamptz) to anon,authenticated;
revoke all on function public.ps05_create_ride(text,text,text,double precision,double precision,text,double precision,double precision,numeric) from public;
grant execute on function public.ps05_create_ride(text,text,text,double precision,double precision,text,double precision,double precision,numeric) to authenticated;
revoke all on function public.ps05_driver_respond(uuid,boolean) from public;
grant execute on function public.ps05_driver_respond(uuid,boolean) to authenticated;
revoke all on function public.ps05_passenger_respond(uuid,boolean) from public;
grant execute on function public.ps05_passenger_respond(uuid,boolean) to authenticated;
revoke all on function public.ps05_driver_ride_transition(uuid,text) from public;
grant execute on function public.ps05_driver_ride_transition(uuid,text) to authenticated;
revoke all on function public.ps05_apply_night_permit(date) from public;
grant execute on function public.ps05_apply_night_permit(date) to authenticated;
revoke all on function public.ps05_review_night_permit(uuid,boolean,date,text) from public;
grant execute on function public.ps05_review_night_permit(uuid,boolean,date,text) to authenticated;
