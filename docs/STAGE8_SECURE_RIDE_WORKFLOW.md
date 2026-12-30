# Stage 8: Secure ride workflow RPCs

## Goal
Move ride request creation, fare calculation, driver offer/acceptance, passenger confirmation, and driver ride progress out of unrestricted browser-side table writes and into authenticated PostgreSQL SECURITY DEFINER functions.

## Migration
`supabase/20261230_stage8_secure_ride_workflow.sql`

Requires the original `ride_portal_migration.sql`, Stage 1 identity roles, Stage 2 vehicle/document foundation, and Stage 7 canonical ride-portal role policies. Apply only to a disposable Supabase project after checking the migration chain and actual schema.

## RPCs
- `ps05_create_ride_request`: passenger role required; validates required labels and 0–10 km distance; reads active fare config and calculates server-side fare; stores authenticated passenger ID.
- `ps05_create_ride_offer`: driver role and verified/approved/current-documents/online/available eligibility required.
- `ps05_respond_ride_offer`: only the offer's owning driver can accept/reject; locks ride and offer; prevents double assignment; accepting expires other pending offers and marks driver unavailable.
- `ps05_confirm_ride`: only requesting passenger can confirm or decline an accepted driver.
- `ps05_update_ride_progress`: only assigned driver can advance permitted states; invalid transitions rejected; availability restored after completion/cancellation.

## Security
- Direct client insert/update/delete is revoked for ride requests and ride offers.
- RPCs use `auth.uid()` and canonical `user_roles`, not client-provided role labels.
- Server fare configuration controls fare breakdown; clients cannot submit their own estimated fare through the create RPC.
- The demo role selector/localStorage workflow is not wired to these RPCs by this stage.

## Important limitations
- SQL has not been applied to hosted Supabase or tested against a live database.
- Before production, test RLS read access, schema compatibility, concurrency, cancellation/refund semantics, expired offers, location/privacy handling, and all transitions in a disposable project.
- Current driver availability is simplified; location matching and dispatch/offer expiry scheduling are not implemented.
- The browser adapter and current demo UI still need a separate carefully tested integration stage.
