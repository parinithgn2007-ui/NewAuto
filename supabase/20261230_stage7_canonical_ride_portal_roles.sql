-- NewAuto / PS-05 Stage 7: unify legacy ride-portal authorization with canonical roles
-- Apply AFTER Stage 1 identity_roles and Stage 2 vehicle_documents.
-- This replaces role checks based on user-editable JWT metadata with database role rows.
-- Review and run manually on a disposable Supabase project first.

begin;

-- Fare configuration: authenticated users can read; only canonical police/admin can manage.
drop policy if exists "Police admin manage fare config" on public.fare_config;
create policy "Police admin manage fare config" on public.fare_config
for all to authenticated
using (public.ps05_has_role('police') or public.ps05_has_role('admin'))
with check (public.ps05_has_role('police') or public.ps05_has_role('admin'));

-- Night permit review is handled by Stage 3 SECURITY DEFINER RPCs.
drop policy if exists "Police manage night permits" on public.night_permits;
create policy "Police manage night permits" on public.night_permits
for select to authenticated
using (public.ps05_has_role('police') or public.ps05_has_role('admin'));

-- Police/admin may view ride requests, but status transitions remain constrained
-- to owner/assigned driver policies and should be moved to RPCs before production.
drop policy if exists "Passenger read own rides" on public.ride_requests;
create policy "Passenger read own rides" on public.ride_requests
for select to authenticated
using (
  passenger_user_id = auth.uid()
  or assigned_driver_id in (select id from public.driver_profiles where user_id=auth.uid())
  or public.ps05_has_role('police') or public.ps05_has_role('admin')
);

drop policy if exists "Assigned passenger or driver update ride" on public.ride_requests;
create policy "Assigned passenger or driver update ride" on public.ride_requests
for update to authenticated
using (
  passenger_user_id = auth.uid()
  or assigned_driver_id in (select id from public.driver_profiles where user_id=auth.uid())
  or public.ps05_has_role('police') or public.ps05_has_role('admin')
)
with check (
  passenger_user_id = auth.uid()
  or assigned_driver_id in (select id from public.driver_profiles where user_id=auth.uid())
  or public.ps05_has_role('police') or public.ps05_has_role('admin')
);

drop policy if exists "Driver read own ride offers" on public.ride_offers;
create policy "Driver read own ride offers" on public.ride_offers
for select to authenticated
using (
  driver_id in (select id from public.driver_profiles where user_id=auth.uid())
  or ride_id in (select id from public.ride_requests where passenger_user_id=auth.uid())
  or public.ps05_has_role('police') or public.ps05_has_role('admin')
);

drop policy if exists "Police/admin manage offers" on public.ride_offers;
create policy "Police/admin manage offers" on public.ride_offers
for all to authenticated
using (public.ps05_has_role('police') or public.ps05_has_role('admin'))
with check (public.ps05_has_role('police') or public.ps05_has_role('admin'));

commit;

-- Remaining production hardening:
-- ride/offer state transitions and fare calculation must be exposed through
-- validated SECURITY DEFINER RPCs; this migration only canonicalizes role checks.
