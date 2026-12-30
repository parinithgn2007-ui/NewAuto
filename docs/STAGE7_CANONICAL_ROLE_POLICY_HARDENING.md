# Stage 7: Canonical role policy hardening

## Why
The original ride portal migration checks `auth.jwt()->'app_metadata'->>'role'` for police/admin. The new identity foundation uses `public.user_roles` as its canonical authorization source. These checks could diverge and make role enforcement inconsistent.

## Migration
`supabase/20261230_stage7_canonical_ride_portal_roles.sql` replaces the fare, night-permit, ride-request and ride-offer role policies with `public.ps05_has_role` checks. Apply after Stage 1 and Stage 2, and after the original `ride_portal_migration.sql`.

## Important limits
- Stage 3's SECURITY DEFINER RPCs remain the intended driver/vehicle/document/permit review path.
- This migration does not yet harden ride state transitions or server-side fare calculation; those need validated RPCs before production.
- SQL has not been applied to hosted Supabase. Test in a disposable project and verify policies against real users/roles.
