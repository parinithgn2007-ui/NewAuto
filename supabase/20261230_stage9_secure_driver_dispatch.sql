-- NewAuto / PS-05 Stage 9: secure, privacy-limited driver dispatch listing
-- Requires original ride_portal_migration.sql and Stages 1, 2, 7 and 8.
-- Apply only after testing the migration chain on a disposable Supabase project.

begin;

-- Drivers cannot directly query passenger ride rows; this RPC exposes only dispatch-safe fields.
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
declare v_driver public.driver_profiles%rowtype;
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

revoke all on function public.ps05_list_available_ride_requests() from public,anon;
grant execute on function public.ps05_list_available_ride_requests() to authenticated;

commit;
