# Stage 9: Secure driver dispatch listing

## Why
Stage 8 lets eligible drivers submit offers, but the driver UI needs a safe way to discover open rides without granting broad SELECT access to passenger records.

## RPC
`public.ps05_list_available_ride_requests()` returns at most 50 active requests with only ride UUID, pickup/destination labels, distance and server-calculated fare, plus request/expiry timestamps.

It does not return passenger name, phone, auth identity, coordinates, or arbitrary passenger history.

Only a signed-in canonical driver who is verified, has an approved vehicle, current license/insurance, and is online/available can call it. Expired, assigned, or already-offered rides are excluded.

## Migration
`supabase/20261230_stage9_secure_driver_dispatch.sql`

Requires the original ride portal schema plus Stages 1, 2, 7 and 8. SQL is committed for review and has not been applied to hosted Supabase.
