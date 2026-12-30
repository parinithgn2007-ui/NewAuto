-- NewAuto / PS-05 Stage 13: fare timezone + coordinate validation
-- Replaces Stage 8 ride-request and offer RPCs without changing their signatures.
-- Requires Stages 1,2,3,7,8,9,10,12 and original ride_portal_migration.sql.
-- Static migration only: test on disposable Supabase before any hosted application.

begin;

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
language plpgsql security definer set search_path=public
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
  v_india_time time;
begin
  if auth.uid() is null or not public.ps05_has_role('passenger') then
    raise exception 'Authenticated passenger role required.';
  end if;
  if nullif(trim(coalesce(p_passenger_name,'')),'') is null
     or nullif(trim(coalesce(p_pickup_label,'')),'') is null
     or nullif(trim(coalesce(p_destination_label,'')),'') is null then
    raise exception 'Passenger name, pickup and destination are required.';
  end if;
  if nullif(trim(coalesce(p_passenger_phone,'')),'') is not null
     and trim(p_passenger_phone) !~ '^[0-9+() -]{7,20}$' then
    raise exception 'Passenger phone format is invalid.';
  end if;
  if p_distance_km is null or p_distance_km <= 0 or p_distance_km > 10 then
    raise exception 'Ride distance must be greater than 0 and no more than 10 km.';
  end if;

  -- Coordinates may be omitted for a labels-only request, but each location
  -- must supply both latitude and longitude and both locations must be complete.
  if (p_pickup_lat is null) <> (p_pickup_lng is null)
     or (p_destination_lat is null) <> (p_destination_lng is null) then
    raise exception 'Each location must provide both latitude and longitude.';
  end if;
  if (p_pickup_lat is null) <> (p_destination_lat is null) then
    raise exception 'Provide coordinates for both pickup and destination, or neither.';
  end if;
  if p_pickup_lat is not null and (
       p_pickup_lat not between -90 and 90
       or p_destination_lat not between -90 and 90
       or p_pickup_lng not between -180 and 180
       or p_destination_lng not between -180 and 180
     ) then
    raise exception 'Pickup or destination coordinates are outside valid geographic ranges.';
  end if;

  select * into v_config from public.fare_config
    where active=true order by updated_at desc limit 1;
  if not found then raise exception 'No active fare configuration.'; end if;
  v_distance := round(p_distance_km,2);
  if v_distance > v_config.max_trip_km then
    raise exception 'Ride exceeds configured distance limit.';
  end if;

  v_india_time := (now() at time zone 'Asia/Kolkata')::time;
  v_night := (v_india_time >= v_config.night_start or v_india_time < v_config.night_end);
  if v_night then
    v_base := v_config.night_base; v_included := v_config.night_included_km; v_rate := v_config.night_per_km;
  else
    v_base := v_config.daytime_base; v_included := v_config.daytime_included_km; v_rate := v_config.daytime_per_km;
  end if;
  v_extra := greatest(0,v_distance-v_included);
  v_fare := v_base + ceil(v_extra*v_rate);
  v_breakdown := jsonb_build_object(
    'distanceKm',v_distance,'isNight',v_night,
    'farePeriod',case when v_night then 'Nighttime' else 'Daytime' end,
    'baseFare',v_base,'includedKm',v_included,'extraKm',v_extra,'perKmRate',v_rate,
    'extraFare',ceil(v_extra*v_rate),'totalFare',v_fare,'currency','INR',
    'timezone','Asia/Kolkata'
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
language plpgsql security definer set search_path=public
as $$
declare
  v_driver public.driver_profiles%rowtype;
  v_ride public.ride_requests%rowtype;
  v_offer public.ride_offers%rowtype;
  v_config public.fare_config%rowtype;
  v_india_time time;
  v_night boolean;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then
    raise exception 'Authenticated driver role required.';
  end if;
  select * into v_driver from public.driver_profiles where user_id=auth.uid() for update;
  if not found or v_driver.verification_status<>'VERIFIED' or v_driver.vehicle_status<>'APPROVED'
     or v_driver.online is not true or v_driver.available is not true
     or v_driver.license_valid_until < (now() at time zone 'Asia/Kolkata')::date
     or v_driver.insurance_valid_until < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Driver must be verified, vehicle approved, documents current and availability on.';
  end if;
  select * into v_ride from public.ride_requests where id=p_ride_id for update;
  if not found or v_ride.status not in ('REQUESTED','OFFERED_TO_DRIVER') or v_ride.expires_at<=now()
     or v_ride.assigned_driver_id is not null then
    raise exception 'Ride is not accepting offers.';
  end if;

  select * into v_config from public.fare_config where active=true order by updated_at desc limit 1;
  if not found then raise exception 'No active fare configuration.'; end if;
  v_india_time := (now() at time zone 'Asia/Kolkata')::time;
  v_night := (v_india_time >= v_config.night_start or v_india_time < v_config.night_end);
  if v_night and not public.ps05_driver_has_current_night_permit(v_driver.id) then
    raise exception 'A current approved night permit is required to offer rides during night hours.';
  end if;

  insert into public.ride_offers(ride_id,driver_id,status)
  values(v_ride.id,v_driver.id,'OFFERED')
  on conflict(ride_id,driver_id) do update set status='OFFERED',offered_at=now(),responded_at=null
  returning * into v_offer;
  update public.ride_requests set status='OFFERED_TO_DRIVER',updated_at=now() where id=v_ride.id;
  return v_offer;
end;
$$;

revoke all on function public.ps05_create_ride_request(text,text,text,text,numeric,double precision,double precision,double precision,double precision) from public,anon;
grant execute on function public.ps05_create_ride_request(text,text,text,text,numeric,double precision,double precision,double precision,double precision) to authenticated;
revoke all on function public.ps05_create_ride_offer(uuid) from public,anon;
grant execute on function public.ps05_create_ride_offer(uuid) to authenticated;

commit;
