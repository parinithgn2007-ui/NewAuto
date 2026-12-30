# Stage 8 secure ride workflow — test checklist

Run in a disposable Supabase project with migrations applied in order. Use real auth accounts assigned canonical passenger/driver/police roles. Never test by applying unreviewed SQL to the hosted demo project.

## Passenger ride creation
- [ ] Unauthenticated call fails.
- [ ] Driver-only account cannot create a ride.
- [ ] Passenger can create a ride with valid labels and distance.
- [ ] Empty passenger name/pickup/destination fails.
- [ ] Distance <= 0, > 10 km, or above active config max fails.
- [ ] Fare breakdown matches active database fare configuration and server-local night window.
- [ ] Client cannot directly insert or edit ride rows.

## Driver offer / accept
- [ ] Unverified driver cannot offer.
- [ ] Driver with unapproved vehicle, expired license/insurance, offline or unavailable status cannot offer.
- [ ] Eligible driver can create one offer per ride.
- [ ] Offer for expired/terminal ride fails.
- [ ] A driver cannot respond to another driver's offer.
- [ ] Only one driver can win concurrent acceptance; second attempt fails.
- [ ] Accepted ride assigns driver and marks driver unavailable.
- [ ] Other outstanding offers are expired.

## Passenger confirmation
- [ ] Another passenger cannot confirm the ride.
- [ ] Ride not in DRIVER_ACCEPTED cannot be confirmed.
- [ ] Passenger confirmation advances to CONFIRMED.
- [ ] Passenger decline cancels and restores assigned driver availability.

## Driver progress
- [ ] Non-assigned driver cannot change ride.
- [ ] Invalid status strings and invalid transitions fail.
- [ ] CONFIRMED -> DRIVER_ARRIVING -> IN_PROGRESS -> COMPLETED works.
- [ ] Driver cancellation allowed only in documented states.
- [ ] Completion/cancellation restores availability only when driver is online, verified and vehicle approved.

## Authorization / deployment
- [ ] Canonical role rows are used; JWT metadata role cannot grant privileges.
- [ ] Passenger/driver cannot directly insert, update, or delete ride_requests/ride_offers.
- [ ] Police/admin read policy works and no unintended update path remains.
- [ ] Migration is idempotent where expected and does not modify legacy demo tables.
- [ ] Verify database column names/types, trigger/function grants and RLS policy interactions before hosted rollout.
