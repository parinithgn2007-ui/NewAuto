# Stage 4: QR vehicle verification and secure police inspections

Requires Stage 1 identity roles, the existing ride portal migration, Stage 2 vehicle/document metadata, and Stage 3 review RPCs.

## What's added
- `vehicle_qr_tokens`: opaque UUID token registry, one active token per vehicle; issue/rotate is police/admin-only. Reissuing deactivates the previous token.
- `ps05_verify_vehicle_qr(token)`: anonymous/authenticated lookup returns only vehicle registration/type and driver/vehicle approval status. It does not expose names, phone numbers, addresses, license/RC numbers, document paths, or profile IDs.
- `police_inspection_records`: append-only client-facing inspection history with authenticated officer identity, result, notes, violation type and nonnegative fine.
- `ps05_record_vehicle_inspection(...)`: police/admin-only RPC validates result and requires a violation type when result is VIOLATION. Officer ID is taken from the signed-in session, never from client input.
- RLS allows police/admin to read inspection records and drivers/police/admin to read QR metadata; clients cannot directly insert/update/delete these records.

## Important integration note
The current website's QR screen and legacy `inspections` table remain unchanged. This migration creates a secure backend foundation only; a later UI/service integration must use the token RPC and inspection RPC instead of demo/localStorage paths. Do not encode personal information in QR content—encode only the opaque token.

## Apply and test
Review and apply only to a disposable/local Supabase project after prerequisite migrations. Hosted Supabase is not changed by this commit. Test:
1. Anonymous lookup with unknown token returns no rows; valid active token returns limited verification fields.
2. Police/admin can issue a token; driver/passenger cannot; issuing again invalidates prior token.
3. Anonymous cannot issue tokens or create inspections.
4. Police/admin inspection records show authenticated officer UUID; client cannot spoof it or directly write rows.
5. Invalid result, missing violation type for VIOLATION, and negative fine are rejected.
6. Inspection history is readable to police/admin only; driver/passenger cannot query it.
7. QR status changes to NOT_VALID_FOR_SERVICE when driver or vehicle is not approved.
8. Existing demo QR, fare calculator, grievance, dashboard and local inspection flows still work before UI integration.

This is a schema/RPC change, not yet an operational QR UI. Validate actual Supabase grants, function owner behavior, and migration order before deployment.
