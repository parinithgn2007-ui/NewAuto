-- NewAuto / PS-05 Stage 8: secure ride workflow RPCs
-- ADDITIVE SECURITY HARDENING. Requires ride_portal_migration.sql, Stage 1 identity,
-- Stage 2 vehicle/document foundation, and Stage 7 canonical role policies.
-- Apply manually to a disposable Supabase project first. Do not run on hosted production
-- until the full migration chain and actual column names have been validated.

begin;

-- Prevent clients from changing ride/offer rows directly. Reads remain governed by RLS.
revoke insert, update, delete on public.ride_requests from anon, authenticated;
revoke insert, update, delete on public.ride_offers from anon, authenticated;

create or replace function public.ps05_create_ride_request(
  p_passenger_name text,
  p_passenger_phone text,
  p_pickup_label text,
  p_destination_label text,
  p_distance_km numeric,
  p_pickup_lat double precision default null,
  p_pickup_lng double precision default null,
  p_destination_lat double precision default null,
  p_destination_lng double precision default null
) returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_distance numeric(6,2);
  v_config public.fare_config%rowtype;
  v_night boolean;
  v_base numeric(10,2);
  v_included numeric(6,2);
  v_rate numeric(10,2);
  v_extra numeric(10,2);
  v_fare numeric(10,2);
  v_breakdown jsonb;
  v_ride public.ride_requests%rowtype;
begin
  if auth.uid() is null or not public.ps05_has_role('passenger') then
    raise exception 'Authenticated passenger role required.';
  end if;
  if nullif(trim(coalesce(p_passenger_name,'')),'') is null
     or nullif(trim(coalesce(p_pickup_label,'')),'') is null
     or nullif(trim(coalesce(p_destination_label,'')),'') is null then
    raise exception 'Passenger name, pickup and destination are required.';
  end if;
  if p_distance_km is null or p_distance_km <= 0 or p_distance_km > 10 then
    raise exception 'Ride distance must be greater than 0 and no more than 10 km.';
  end if;
  select * into v_config from public.fare_config
    where active=true order by updated_at desc limit 1;
  if not found then raise exception 'No active fare configuration.'; end if;
  v_distance := round(p_distance_km,2);
  if v_distance > v_config.max_trip_km then raise exception 'Ride exceeds configured distance limit.'; end if;
  v_night := (localtime >= v_config.night_start or localtime < v_config.night_end);
  if v_night then
    v_base := v_config.night_base; v_included := v_config.night_included_km; v_rate := v_config.night_per_km;
  else
    v_base := v_config.daytime_base; v_included := v_config.daytime_included_km; v_rate := v_config.daytime_per_km;
  end if;
  v_extra := greatest(0, v_distance-v_included);
  v_fare := v_base + ceil(v_extra*v_rate);
  v_breakdown := jsonb_build_object(
    'distanceKm',v_distance,'isNight',v_night,'farePeriod',case when v_night then 'Nighttime' else 'Daytime' end,
    'baseFare',v_base,'includedKm',v_included,'extraKm',v_extra,'perKmRate',v_rate,
    'extraFare',ceil(v_extra*v_rate),'totalFare',v_fare,'currency','INR'
  );
  insert into public.ride_requests(
    passenger_user_id,passenger_name,passenger_phone,pickup_label,pickup_lat,pickup_lng,
    destination_label,destination_lat,destination_lng,distance_km,fare_breakdown,estimated_fare,status
  ) values (
    auth.uid(),trim(p_passenger_name),nullif(trim(coalesce(p_passenger_phone,'')),''),
    trim(p_pickup_label),p_pickup_lat,p_pickup_lng,trim(p_destination_label),
    p_destination_lat,p_destination_lng,v_distance,v_breakdown,v_fare,'REQUESTED'
  ) returning * into v_ride;
  return v_ride;
end;
$$;

create or replace function public.ps05_create_ride_offer(p_ride_id uuid)
returns public.ride_offers
language plpgsql
security definer
set search_path = public
as $$
declare v_driver public.driver_profiles%rowtype; v_ride public.ride_requests%rowtype; v_offer public.ride_offers%rowtype;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then raise exception 'Authenticated driver role required.'; end if;
  select * into v_driver from public.driver_profiles where user_id=auth.uid() for update;
  if not found or v_driver.verification_status<>'VERIFIED' or v_driver.vehicle_status<>'APPROVED'
     or v_driver.online is not true or v_driver.available is not true
     or v_driver.license_valid_until<current_date or v_driver.insurance_valid_until<current_date then
    raise exception 'Driver must be verified, vehicle approved, documents current and availability on.';
  end if;
  select * into v_ride from public.ride_requests where id=p_ride_id for update;
  if not found or v_ride.status not in ('REQUESTED','OFFERED_TO_DRIVER') or v_ride.expires_at<=now() then
    raise exception 'Ride is not accepting offers.';
  end if;
  insert into public.ride_offers(ride_id,driver_id,status)
  values(v_ride.id,v_driver.id,'OFFERED')
  on conflict(ride_id,driver_id) do update set status='OFFERED',offered_at=now(),responded_at=null
  returning * into v_offer;
  update public.ride_requests set status='OFFERED_TO_DRIVER',updated_at=now() where id=v_ride.id;
  return v_offer;
end;
$$;

create or replace function public.ps05_respond_ride_offer(p_offer_id uuid,p_decision text)
returns public.ride_offers
language plpgsql
security definer
set search_path = public
as $$
declare v_driver public.driver_profiles%rowtype; v_offer public.ride_offers%rowtype; v_ride public.ride_requests%rowtype;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then raise exception 'Authenticated driver role required.'; end if;
  if p_decision not in ('ACCEPTED','REJECTED') then raise exception 'Decision must be ACCEPTED or REJECTED.'; end if;
  select * into v_driver from public.driver_profiles where user_id=auth.uid();
  select * into v_offer from public.ride_offers where id=p_offer_id and driver_id=v_driver.id for update;
  if not found or v_offer.status<>'OFFERED' then raise exception 'Offer unavailable.'; end if;
  select * into v_ride from public.ride_requests where id=v_offer.ride_id for update;
  if v_ride.status not in ('REQUESTED','OFFERED_TO_DRIVER') or v_ride.expires_at<=now() then raise exception 'Ride expired or already assigned.'; end if;
  if p_decision='ACCEPTED' then
    if v_driver.verification_status<>'VERIFIED' or v_driver.vehicle_status<>'APPROVED' or not v_driver.online or not v_driver.available then
      raise exception 'Driver is not currently eligible to accept rides.';
    end if;
    if v_ride.assigned_driver_id is not null then raise exception 'Ride already has an assigned driver.'; end if;
    update public.ride_requests set assigned_driver_id=v_driver.id,status='DRIVER_ACCEPTED',updated_at=now() where id=v_ride.id;
    update public.ride_offers set status='ACCEPTED',responded_at=now() where id=v_offer.id returning * into v_offer;
    update public.driver_profiles set available=false,updated_at=now() where id=v_driver.id;
    update public.ride_offers set status='EXPIRED',responded_at=now() where ride_id=v_ride.id and id<>v_offer.id and status='OFFERED';
  else
    update public.ride_offers set status='REJECTED',responded_at=now() where id=v_offer.id returning * into v_offer;
  end if;
  return v_offer;
end;
$$;

create or replace function public.ps05_confirm_ride(p_ride_id uuid,p_confirm boolean)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare v_ride public.ride_requests%rowtype;
begin
  if auth.uid() is null or not public.ps05_has_role('passenger') then raise exception 'Authenticated passenger role required.'; end if;
  select * into v_ride from public.ride_requests where id=p_ride_id and passenger_user_id=auth.uid() for update;
  if not found or v_ride.status<>'DRIVER_ACCEPTED' then raise exception 'Ride is not awaiting passenger confirmation.'; end if;
  update public.ride_requests set status=case when p_confirm then 'CONFIRMED' else 'CANCELLED_BY_PASSENGER' end,
    updated_at=now() where id=p_ride_id returning * into v_ride;
  if not p_confirm then update public.driver_profiles set available=true,updated_at=now() where id=v_ride.assigned_driver_id; end if;
  return v_ride;
end;
$$;

create or replace function public.ps05_update_ride_progress(p_ride_id uuid,p_next_status text)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare v_driver public.driver_profiles%rowtype; v_ride public.ride_requests%rowtype;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then raise exception 'Authenticated driver role required.'; end if;
  if p_next_status not in ('DRIVER_ARRIVING','IN_PROGRESS','COMPLETED','CANCELLED_BY_DRIVER') then raise exception 'Unsupported ride progress state.'; end if;
  select * into v_driver from public.driver_profiles where user_id=auth.uid();
  select * into v_ride from public.ride_requests where id=p_ride_id and assigned_driver_id=v_driver.id for update;
  if not found then raise exception 'Ride not assigned to this driver.'; end if;
  if not ((v_ride.status='CONFIRMED' and p_next_status in ('DRIVER_ARRIVING','CANCELLED_BY_DRIVER'))
       or (v_ride.status='DRIVER_ARRIVING' and p_next_status in ('IN_PROGRESS','CANCELLED_BY_DRIVER'))
       or (v_ride.status='IN_PROGRESS' and p_next_status in ('COMPLETED','CANCELLED_BY_DRIVER'))) then
    raise exception 'Invalid ride state transition.';
  end if;
  update public.ride_requests set status=p_next_status,updated_at=now() where id=p_ride_id returning * into v_ride;
  if p_next_status in ('COMPLETED','CANCELLED_BY_DRIVER') then
    update public.driver_profiles set available=(online and verification_status='VERIFIED' and vehicle_status='APPROVED'),updated_at=now() where id=v_driver.id;
  end if;
  return v_ride;
end;
$$;

revoke all on function public.ps05_create_ride_request(text,text,text,text,numeric,double precision,double precision,double precision,double precision) from public,anon;
revoke all on function public.ps05_create_ride_offer(uuid) from public,anon;
revoke all on function public.ps05_respond_ride_offer(uuid,text) from public,anon;
revoke all on function public.ps05_confirm_ride(uuid,boolean) from public,anon;
revoke all on function public.ps05_update_ride_progress(uuid,text) from public,anon;
grant execute on function public.ps05_create_ride_request(text,text,text,text,numeric,double precision,double precision,double precision,double precision) to authenticated;
grant execute on function public.ps05_create_ride_offer(uuid) to authenticated;
grant execute on function public.ps05_respond_ride_offer(uuid,text) to authenticated;
grant execute on function public.ps05_confirm_ride(uuid,boolean) to authenticated;
grant execute on function public.ps05_update_ride_progress(uuid,text) to authenticated;

commit;
