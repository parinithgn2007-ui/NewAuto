# Stage 4 — Vehicle QR verification and police inspection ledger

## Scope
Additive SQL only. This stage introduces an opaque QR-token registry and authenticated inspection records while leaving the existing demo QR page, legacy `inspections` table, localStorage flows, and dashboard untouched.

## Apply order
1. Stage 1 identity/roles
2. Existing `ride_portal_migration.sql`
3. Stage 2 vehicle/document metadata
4. Stage 3 police review RPCs
5. `20261230_stage4_qr_inspection.sql`

Review and run only on a disposable Supabase project first. It has not been applied to the hosted project.

## QR behavior
- `ps05_issue_vehicle_qr(vehicle_id)` is police/admin-only; it rotates prior active token and returns a 256-bit random hex token.
- QR content should contain only this returned opaque token (or a URL carrying it), never personal/document data.
- Database stores SHA-256 hash only; lost QR is rotated, not recovered.
- `ps05_verify_vehicle_qr(token)` is callable without sign-in and returns only plate, vehicle type, approval statuses and validity flag for currently approved driver+vehicle. Invalid, revoked or unapproved tokens return an empty/invalid row.
- Public verification reveals no name, phone, license, address or uploaded document details.

## Inspection behavior
- `ps05_record_inspection(vehicle_id,result,violation_type,notes,fine_amount)` requires authenticated police/admin role and writes an immutable inspection record.
- Violation requires a type; fine must be nonnegative.
- Police/admin can read records under RLS; clients cannot directly insert/update/delete.
- This is a separate normalized ledger; the existing dashboard's legacy inspection data remains unchanged until a later, explicitly tested UI bridge.

## Preflight / validation
- Confirm Supabase provides `pgcrypto` functions `gen_random_bytes`, `digest`, and `encode` (often available via extensions schema). If extension functions live elsewhere, adjust function search_path only after checking the project.
- Test on disposable data: issue QR as police/admin; verify valid token; rotate and verify old token invalid; test malformed token; verify pending/rejected driver or vehicle does not validate; attempt issue/record as passenger/driver and expect denial; record Passed/Warning/Violation and reject missing violation type or negative fine; confirm direct table writes denied; confirm public verification does not expose PII.
- Confirm auth role assignment is trusted (Stage 1); the dashboard demo role switch is not authorization.
- No front-end changes in this stage, no hosted database changes, no change to fare policy or existing data.
