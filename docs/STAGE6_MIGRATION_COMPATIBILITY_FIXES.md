# Stage 6: Migration compatibility corrections

A source-schema check against `supabase/ride_portal_migration.sql` found two integration blockers in Stage 3. They are corrected in the Stage 3 SQL file on this branch:

1. The ride-portal base `driver_profiles` schema does not define `night_permit_status` or `night_permit_valid_until`, while the night-permit review RPC writes them. Stage 3 now adds both columns if missing.
2. Stage 3 previously revoked INSERT as well as UPDATE/DELETE on `driver_profiles`. That would block the existing RLS-protected pending driver registration policy. It now revokes direct UPDATE/DELETE only, preserving pending registration INSERT subject to the base RLS policy.

## Important rollout caveat
This is a source-level compatibility correction, not a validated live migration. Apply Stage 1–4 only to a disposable Supabase project after confirming the actual hosted schema and existing policies. Verify driver registration, police review, vehicle review, document review, and night permit review end-to-end before production use.
