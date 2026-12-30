# Stage 12 — Night permit enforcement in secure dispatch

## Change
Stage 12 replaces the secure Stage 9 driver dispatch listing and Stage 8 offer-response RPC.

During the configured night window, using the explicit `Asia/Kolkata` timezone and active `fare_config.night_start/night_end`, a driver must have:
- canonical driver role and a verified driver profile;
- approved vehicle, online/available status, and current license/insurance;
- `night_permit_status='APPROVED'`;
- `night_permit_valid_until` on or after the current India-local date.

The permit is checked twice: before listing dispatch requests and again transactionally when accepting an offer. This avoids relying on a stale dispatch list if the time window or permit validity changes.

## Apply order
Apply after Stages 1, 2, 3, 7, 8, 9, 10 and after the actual base ride-portal schema has been checked. Stage 12 supersedes the dispatch RPC from Stage 9 and the offer-response RPC from Stage 8. Keep the migration file in the history; do not edit earlier migrations that may already have been applied.

## Test matrix for disposable Supabase
1. Daytime + verified/approved driver with current documents + no night permit: dispatch listing and offer acceptance should remain allowed.
2. Nighttime + no permit: dispatch listing raises a permit-required error; acceptance raises a permit-required error.
3. Nighttime + rejected/pending permit: same denial.
4. Nighttime + approved permit expiring yesterday (India date): same denial.
5. Nighttime + approved permit valid through today: listing and acceptance proceed if all other driver checks pass.
6. Listing shown in daytime, then driver attempts acceptance after night window starts without a permit: acceptance is denied.
7. Permit approved/revoked by police between listing and acceptance: acceptance rechecks current database state.
8. Police/admin/passenger/anonymous call dispatch or accept RPC: role checks deny unauthorized calls.
9. Confirm RPC execute grants and RLS remain correct after migration.
10. Test day/night boundaries exactly at configured start and end values in Asia/Kolkata.

## Limitations
Static source-level work only. This migration has not been executed against PostgreSQL or Supabase, and no live data or hosted schema has been changed. Validate the function signatures, fare_config fields, permit state transitions and grants on a disposable project before deployment.
