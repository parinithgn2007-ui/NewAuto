# PS-05 SQL Compatibility Review — Findings

**Branch:** `integration/ps5-feature-upgrade`  
**Scope:** Static review of NewAuto's existing ride portal schema and Stage 1–13 SQL files.  
**Status:** Findings only; no database execution or hosted Supabase changes were performed.

## Confirmed schema alignment

The original `ride_portal_migration.sql` defines the fields referenced by Stages 2–4 and 8–10, including:
- `driver_profiles.id/user_id/verification_status/vehicle_status/online/available/license_valid_until/insurance_valid_until`
- `fare_config.daytime_base/daytime_included_km/daytime_per_km/night_base/night_included_km/night_per_km/night_start/night_end/max_trip_km/active/updated_at`
- `ride_requests.passenger_user_id/pickup_label/destination_label/distance_km/fare_breakdown/estimated_fare/status/assigned_driver_id/expires_at/created_at`
- `ride_offers.ride_id/driver_id/status/responded_at`

This confirms the main column names used by Stage 8 and 9 against the checked-in migration source, but does not prove PostgreSQL execution or RLS behavior.

## Findings requiring correction or explicit testing

### 1. Stage 8 fare period uses database session local time
Stage 8 determines day/night using `localtime`, while the original secure fare helper uses `Asia/Kolkata`. If Supabase's session timezone is not India time, the server-created ride fare may classify the ride period differently from the established fare helper/UI. Before live use, standardize on explicit `Asia/Kolkata` time and test boundary times at 22:00 and 06:00.

### 2. Stage 8 accepts unvalidated optional coordinates
Stage 8 originally allowed partial/unvalidated coordinates. **Stage 13 replaces the ride-request RPC**: coordinate-less labels-only requests remain supported, but partial pairs or one-sided pickup/destination coordinate sets are rejected, and supplied coordinates must be within latitude/longitude ranges. Production map flows should require coordinates and a trusted route-distance service.

### 3. Stage 4 migration naming duplication
The branch contains both `20261230_stage4_qr_inspection.sql` and `20261230_stage4_qr_inspections.sql`. They define different table/function contracts (`vehicle_qr_tokens.token` and `police_inspection_records.inspection_result` vs `token_hash` and `ps05_inspection_records.result`). Do not apply both. The plural filename is the documented Stage 4 implementation and the secure adapter's intended contract; the singular file should be treated as legacy/duplicate until explicitly reconciled.

### 4. Stage 8/9 do not enforce approved night permit
The current Stage 8 ride offer/acceptance and Stage 9 dispatch eligibility validate driver and vehicle approval and license/insurance dates, but do not check for an approved night permit when accepting or listing rides during the night window. The earlier secure ride function did check permits. Confirm policy, then add the night-permit eligibility check to dispatch and acceptance if it remains required.

### 5. Stage 10 does not replace the demo workflow
Stage 10 only replaces the secure RPC. Existing localStorage demo paths and role preview remain separate. Do not represent the demo role selector as real authorization or claim secure workflow integration is live.

## Required validation before production
1. Apply the exact migration chain to a disposable Supabase project in documented order.
2. Confirm only the plural Stage 4 migration is used, and validate adapter RPC/table names.
3. Test role-negative cases, direct table-write denial, QR token issuance/verification, driver review, permit review and every ride transition.
4. Standardize fare time zone and verify day/night edge times.
5. Validate coordinate input rules and night permit dispatch policy.
6. Test two drivers accepting one ride concurrently; only one should win.
7. Test passenger decline with online/offline/unapproved/expired driver and active-ride cases.
8. Inspect grants and RLS as anon, passenger, driver, police, admin and database owner.

## Limitations
Static source inspection only. No live Supabase schema, SQL parser, disposable database, browser end-to-end, or concurrency test was available during this review. No migration has been applied to hosted Supabase.
