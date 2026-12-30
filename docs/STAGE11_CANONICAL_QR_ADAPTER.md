# Stage 11 — Canonical secure QR adapter schema

## Why
The branch had two incompatible Stage 4 SQL variants. The adapter in `src/lib/securePs05Service.js` expects:
- opaque QR token verification RPC argument `p_token` as UUID;
- verification fields `driver_verification_status`, `vehicle_approval_status`, `qr_status`;
- inspection history table `police_inspection_records`;
- issue/rotate RPC returning a UUID;
- inspection RPC `ps05_record_vehicle_inspection`.

The plural Stage 4 file instead used hashed text tokens and a different inspection table/RPC name, while the singular Stage 4 file matched adapter names but stored raw UUID tokens. This Stage 11 migration establishes a single hashed-token schema with the adapter's expected names and return shapes.

## Migration behavior
- Detects the two Stage 4 table shapes; hashes existing UUID token values only when the legacy raw-token column exists, and preserves an already-hashed schema.
- Makes the token hash unique and versioned.
- Recreates verification and issue/rotate RPCs using SHA-256 of the UUID token.
- Establishes the adapter's inspection table and RPC contract.
- Revokes direct client inspection writes and grants controlled RPC execution.
- Existing QR values must be reissued after applying; old QR codes will no longer verify.

## Apply order and caution
Apply after Stage 1 identity, original ride portal migration, Stage 2 vehicle/document foundation, and Stage 3 review RPCs. Use the corrected Stage 11 as the canonical QR schema correction after whichever Stage 4 variant was already installed in the disposable test database. It now conditionally handles the raw `token` column rather than assuming it exists. Do not apply both Stage 4 variants to one database.

**Not run against PostgreSQL or hosted Supabase.** Check any existing inspection table/data before applying; this migration creates the adapter-compatible table if absent but does not automatically copy rows from `ps05_inspection_records`. Back up and manually migrate history if needed.
