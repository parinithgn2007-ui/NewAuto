-- NewAuto / PS-05 Stage 12: enforce night permit during secure driver dispatch/acceptance
-- Corrective migration for Stages 8 and 9. Requires Stage 3 permit review fields and
-- Stage 8 secure ride RPCs. Static authored migration; validate in disposable Supabase first.
-- No hosted database is changed by this commit.

begin;

-- India-time night window follows the existing fare configuration (night_start/night_end).
-- A driver needs an approved, currently valid permit only when dispatch/acceptance occurs at night.
create or replace function public.ps05_driver_has_current_night_permit(p_driver_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.driver_profiles d
    where d.id=p_driver_profile_id
      and d.night_permit_status='APPROVED'
      and d.night_permit_valid_until >= (now() at time zone 'Asia/Kolkata')::date
  );
$$;

revoke all on function public.ps05_driver_has_current_night_permit(uuid) from public,anon,authenticated;

-- Replace dispatch listing with explicit India-time night permit enforcement.
create or replace function public.ps05_list_available_ride_requests()
returns table (
  ride_id uuid,
  pickup_label text,
  destination_label text,
  distance_km numeric,
  estimated_fare numeric,
  requested_at timestamptz,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver public.driver_profiles%rowtype;
  v_config public.fare_config%rowtype;
  v_night boolean;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then
    raise exception 'Authenticated driver role required.';
  end if;

  select * into v_driver from public.driver_profiles where user_id=auth.uid();
  if not found or v_driver.verification_status<>'VERIFIED' or v_driver.vehicle_status<>'APPROVED'
     or v_driver.online is not true or v_driver.available is not true
     or v_driver.license_valid_until<current_date or v_driver.insurance_valid_until<current_date then
    raise exception 'Driver is not eligible to view dispatch requests.';
  end if;

  select * into v_config from public.fare_config where active=true order by updated_at desc limit 1;
  if not found then raise exception 'No active fare configuration.'; end if;
  v_night := ((now() at time zone 'Asia/Kolkata')::time >= v_config.night_start
              or (now() at time zone 'Asia/Kolkata')::time < v_config.night_end);
  if v_night and not public.ps05_driver_has_current_night_permit(v_driver.id) then
    raise exception 'A current approved night permit is required for night dispatch.';
  end if;

  return query
    select r.id,r.pickup_label,r.destination_label,r.distance_km,r.estimated_fare,r.created_at,r.expires_at
    from public.ride_requests r
    where r.status in ('REQUESTED','OFFERED_TO_DRIVER')
      and r.expires_at>now()
      and r.assigned_driver_id is null
      and not exists (
        select 1 from public.ride_offers o
        where o.ride_id=r.id and o.driver_id=v_driver.id and o.status in ('OFFERED','ACCEPTED')
      )
    order by r.created_at asc
    limit 50;
end;
$$;

-- Recreate offer acceptance to enforce permit at the moment a driver accepts.
create or replace function public.ps05_respond_ride_offer(p_offer_id uuid,p_decision text)
returns public.ride_offers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver public.driver_profiles%rowtype;
  v_offer public.ride_offers%rowtype;
  v_ride public.ride_requests%rowtype;
  v_config public.fare_config%rowtype;
  v_night boolean;
begin
  if auth.uid() is null or not public.ps05_has_role('driver') then
    raise exception 'Authenticated driver role required.';
  end if;
  if p_decision not in ('ACCEPTED','REJECTED') then
    raise exception 'Decision must be ACCEPTED or REJECTED.';
  end if;

  select * into v_driver from public.driver_profiles where user_id=auth.uid() for update;
  if not found then raise exception 'Driver profile not found.'; end if;
  select * into v_offer from public.ride_offers where id=p_offer_id and driver_id=v_driver.id for update;
  if not found or v_offer.status<>'OFFERED' then raise exception 'Offer unavailable.'; end if;
  select * into v_ride from public.ride_requests where id=v_offer.ride_id for update;
  if not found or v_ride.status not in ('REQUESTED','OFFERED_TO_DRIVER') or v_ride.expires_at<=now() then
    raise exception 'Ride expired or already assigned.';
  end if;

  if p_decision='ACCEPTED' then
    if v_driver.verification_status<>'VERIFIED' or v_driver.vehicle_status<>'APPROVED'
       or v_driver.online is not true or v_driver.available is not true
       or v_driver.license_valid_until<current_date or v_driver.insurance_valid_until<current_date then
      raise exception 'Driver is not currently eligible to accept rides.';
    end if;
    if v_ride.assigned_driver_id is not null then raise exception 'Ride already has an assigned driver.'; end if;

    select * into v_config from public.fare_config where active=true order by updated_at desc limit 1;
    if not found then raise exception 'No active fare configuration.'; end if;
    v_night := ((now() at time zone 'Asia/Kolkata')::time >= v_config.night_start
                or (now() at time zone 'Asia/Kolkata')::time < v_config.night_end);
    if v_night and not public.ps05_driver_has_current_night_permit(v_driver.id) then
      raise exception 'A current approved night permit is required to accept rides during night hours.';
    end if;

    update public.ride_requests set assigned_driver_id=v_driver.id,status='DRIVER_ACCEPTED',updated_at=now()
      where id=v_ride.id;
    update public.ride_offers set status='ACCEPTED',responded_at=now() where id=v_offer.id returning * into v_offer;
    update public.driver_profiles set available=false,updated_at=now() where id=v_driver.id;
    update public.ride_offers set status='EXPIRED',responded_at=now()
      where ride_id=v_ride.id and id<>v_offer.id and status='OFFERED';
  else
    update public.ride_offers set status='REJECTED',responded_at=now() where id=v_offer.id returning * into v_offer;
  end if;
  return v_offer;
end;
$$;

revoke all on function public.ps05_list_available_ride_requests() from public,anon;
grant execute on function public.ps05_list_available_ride_requests() to authenticated;
revoke all on function public.ps05_respond_ride_offer(uuid,text) from public,anon;
grant execute on function public.ps05_respond_ride_offer(uuid,text) to authenticated;

commit;
