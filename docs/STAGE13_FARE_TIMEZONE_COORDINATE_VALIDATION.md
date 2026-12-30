# Stage 13 — Fare timezone and coordinate validation

## Scope
Stage 13 replaces the Stage 8 `ps05_create_ride_request` and `ps05_create_ride_offer` RPCs without changing their signatures.

## Fixes
- Fare period selection uses explicit `Asia/Kolkata` time, matching the original `ps05_calculate_fare` helper and Stage 12 permit enforcement.
- Fare snapshot records its timezone.
- Pickup/destination coordinates can be omitted together for labels-only requests, but partial coordinate pairs are rejected.
- If coordinates are supplied, both pickup and destination must be present; latitude is restricted to -90..90 and longitude to -180..180.
- Passenger phone input, when supplied, receives basic format validation.
- Driver license and insurance date checks use the India-local date.
- Direct offer creation also checks for an approved, current night permit during the configured night window, preventing a caller from bypassing the dispatch-list gate by guessing a ride UUID.

## Migration order
Apply Stage 13 after Stages 1, 2, 3, 7, 8, 9, 10, 12 and the base `ride_portal_migration.sql`. It supersedes the Stage 8 ride request and offer creation functions. Preserve prior migration files in history.

## Disposable Supabase test cases
1. Set database session timezone to UTC; request at 21:59:59 India time and verify daytime fare.
2. Request at exactly configured night start (default 22:00 India time) and verify night fare.
3. Request at exactly configured night end (default 06:00 India time) and verify daytime fare.
4. Verify the fare breakdown contains `timezone: Asia/Kolkata` and matches the established secure fare helper for the same distance/time.
5. Labels-only request with all four coordinates null succeeds.
6. Only pickup latitude supplied, or only pickup longitude supplied: rejected.
7. Pickup coordinates supplied but destination coordinates absent: rejected; reverse case also rejected.
8. Both locations supplied with valid coordinates: succeeds.
9. Latitude 90.1 or longitude 180.1: rejected; negative boundary values within range accepted.
10. Malformed optional passenger phone: rejected.
11. Daytime eligible driver without permit can create an offer.
12. Nighttime driver without, pending, rejected, revoked or expired permit cannot create an offer.
13. Nighttime driver with current approved permit can create an offer if all other eligibility checks pass.
14. Driver documents valid by India-local date but server session date differs: verify India-local date is used consistently.
15. Confirm RPC signature, grants, RLS, and Stage 12 dispatch/acceptance remain intact.

## Limitations
This is static SQL authoring/review only. No PostgreSQL parser, disposable Supabase project or hosted migration was run. The coordinate-less option remains intentionally supported for text-only demo/localization flows; a production map-based workflow should require coordinates and a trusted route distance rather than trusting client-provided distance.
