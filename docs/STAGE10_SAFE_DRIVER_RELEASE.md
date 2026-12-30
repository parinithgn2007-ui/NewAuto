# Stage 10 — Safe driver release after passenger decline

## Purpose
Corrects the Stage 8 `ps05_confirm_ride` cancellation path. A passenger declining an accepted driver must release that driver without automatically marking them available if they are offline, unverified, have an unapproved vehicle, or have expired required documents.

## Change
- Replaces the Stage 8 confirmation RPC using the same signature.
- Passenger ownership and role checks remain enforced.
- Passenger decline changes ride state to `CANCELLED_BY_PASSENGER`.
- Driver availability is recalculated from online status, driver verification, vehicle approval, license/insurance validity, and absence of another active ride.
- The accepted offer is recorded as `PASSENGER_DECLINED`.
- Grants execute only to authenticated clients; clients still cannot directly write ride/offer rows under Stage 8.

## Dependencies and safety
Requires the original `supabase/ride_portal_migration.sql`, Stage 1 identity roles, Stage 2 vehicles/documents, Stage 7 canonical role policies, and Stage 8 secure ride workflow.

This is a manual SQL migration. It has **not** been applied to hosted Supabase or validated against a live database. Test the full migration chain on a disposable Supabase project first. Keep the current demo and `main` untouched.

## Test checklist
1. Passenger declines a driver: ride becomes `CANCELLED_BY_PASSENGER`, accepted offer becomes `PASSENGER_DECLINED`.
2. Driver is online, verified, vehicle approved, documents current, and has no other active ride: availability becomes true.
3. Driver is offline: availability remains false.
4. Driver is unverified or vehicle not approved: availability remains false.
5. License or insurance expired: availability remains false.
6. Driver has another active ride: availability remains false.
7. Passenger cannot decline another user's ride.
8. Unauthenticated and non-passenger callers are rejected.
9. Direct authenticated table writes to rides/offers remain denied after Stage 8.
