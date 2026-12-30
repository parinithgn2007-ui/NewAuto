# PS-05 live implementation status — integration branch

**Branch:** `integration/ps5-feature-upgrade`  
**Scope:** React live tools + Supabase migration additions. Existing demo flows remain unchanged.

## Frontend wiring completed
- Secure Live Tools navigation and app route.
- Public-safe secure QR verification using the Stage 11 UUID token RPC contract.
- Police/admin QR issue and rotate with one-time token display and copy control.
- Secure police inspection recording and authenticated inspection history.
- Passenger live ride creation and own-ride queue with driver confirmation/decline.
- Driver server-filtered dispatch, offer creation/response and ride progress controls.
- Driver private document upload now creates matching pending metadata.
- Secure enforcement panel supports pending driver, vehicle, document and night-permit review. Document preview uses a short-lived signed URL.
- Live features use actual Supabase Auth roles; local role switching is never accepted as authorization.

## Fresh test Supabase project changes
Project: `wlrfdabzjlcwuqzzovpp` (separate PS-05 test project; existing projects untouched).

Migration history observed before this pass already included the base ride portal and Stages 1–15 plus the driver-owned pending vehicle insert and RPC execute hardening. Applied during this pass:
- `ps05_stage16_private_document_storage_and_metadata`: private 10 MB JPEG/PNG/PDF bucket, owner upload/read/delete, police/admin read, and driver-owned pending document metadata insert.
- `ps05_stage17_allow_secure_qr_rotation`: removes the inherited single-token-per-vehicle unique constraint and adds vehicle+version uniqueness so rotation can insert a replacement token after revoking the old one.
- `ps05_stage18_secure_driver_vehicle_registration`: adds a role-checked, atomic driver+vehicle registration RPC and restores authenticated INSERT privilege for driver document metadata, still guarded by Stage 16 owner-only RLS.

Stages 16–18 returned success and are visible in project migration history. The project currently has the PS-05 base + stages 1–3, 7–15, plus two earlier corrective migrations and Stages 16–18. The old Supabase projects and NewAuto `main` were not modified.

## Validation and limitations
- GitHub Actions run #117 for the latest head `36d5cfdd71cdc4f870aac492bb818009cfb62faa` completed successfully: npm ci + production Vite build green.
- Supabase table/migration inventory was read from the separate test project; no real driver or officer accounts were provisioned by this pass.
- CI now runs lightweight Node tests for secure QR token parsing before the production build. A first test run exposed Node's ESM extension resolution issue; the parser was split into a pure module and the workflow upgraded to Node 22 to match Supabase client engine requirements. CI run #139 passed both parser tests and production Vite build.
- Authenticated browser E2E, Storage upload/signed URL workflow, QR issue-rotate-verify, review RPC permissions, and ride lifecycle across passenger+driver sessions remain to be exercised with synthetic test accounts.
- No police/admin role was self-created; trusted provisioning is intentionally required.
- This is an integration/test branch, not production-ready security certification. Do not merge or claim fully audited until the role-negative and browser workflows are verified.
