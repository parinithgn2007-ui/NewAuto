-- NewAuto / PS-05 Stage 10: safe driver release on passenger decline/cancel
-- Corrective migration for Stage 8 secure ride workflow.
-- Apply only after validating the full migration chain on a disposable Supabase project.
-- No hosted Supabase changes are made by committing this file.

begin;

create or replace function public.ps05_confirm_ride(p_ride_id uuid,p_confirm boolean)
returns public.ride_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.ride_requests%rowtype;
  v_driver public.driver_profiles%rowtype;
begin
  if auth.uid() is null or not public.ps05_has_role('passenger') then
    raise exception 'Authenticated passenger role required.';
  end if;

  select * into v_ride
  from public.ride_requests
  where id=p_ride_id and passenger_user_id=auth.uid()
  for update;

  if not found or v_ride.status<>'DRIVER_ACCEPTED' then
    raise exception 'Ride is not awaiting passenger confirmation.';
  end if;

  update public.ride_requests
  set status=case when p_confirm then 'CONFIRMED' else 'CANCELLED_BY_PASSENGER' end,
      updated_at=now()
  where id=p_ride_id
  returning * into v_ride;

  if not p_confirm and v_ride.assigned_driver_id is not null then
    select * into v_driver
    from public.driver_profiles
    where id=v_ride.assigned_driver_id
    for update;

    -- Release the driver, but never make an unapproved, expired, or offline
    -- driver dispatch-eligible as a side effect of passenger cancellation.
    update public.driver_profiles
    set available=(
          online is true
          and verification_status='VERIFIED'
          and vehicle_status='APPROVED'
          and license_valid_until>=current_date
          and insurance_valid_until>=current_date
          and not exists (
            select 1 from public.ride_requests active
            where active.assigned_driver_id=public.driver_profiles.id
              and active.id<>v_ride.id
              and active.status in ('DRIVER_ACCEPTED','CONFIRMED','DRIVER_ARRIVING','IN_PROGRESS')
          )
        ),
        updated_at=now()
    where id=v_driver.id;

    update public.ride_offers
    set status='PASSENGER_DECLINED',responded_at=now()
    where ride_id=v_ride.id
      and driver_id=v_driver.id
      and status='ACCEPTED';
  end if;

  return v_ride;
end;
$$;

revoke all on function public.ps05_confirm_ride(uuid,boolean) from public,anon;
grant execute on function public.ps05_confirm_ride(uuid,boolean) to authenticated;

commit;
