# Stage 5: secure frontend service adapters

Stage 5 adds a dedicated frontend adapter, `src/lib/securePs05Service.js`, for the Stage 4 secure QR and inspection RPCs without replacing the working demo services.

## Adapter methods
- `extractQrToken(input)`: accepts opaque UUID token or URL query `token=` / `qr=`; rejects legacy vehicle-number QR content.
- `verifySecureVehicleQr(input)`: calls the public-safe `ps05_verify_vehicle_qr` RPC.
- `issueOrRotateVehicleQr(vehicleId)`: requires signed-in session and police/admin role lookup, then calls trusted issuance RPC.
- `recordSecureInspection(...)`: requires signed-in police/admin, calls trusted inspection RPC; officer identity remains server-derived.
- `loadSecureInspectionHistory(vehicleId?)`: reads the protected history and is independently restricted by RLS.

## Existing website protection
This adapter is not yet wired to the demo role switcher or legacy QR/inspection form. The existing demo selector is presentation-only and must never grant live enforcement privileges. The current UI still accepts plate numbers and writes demo inspection records; switching those paths to secure RPCs needs a separate authenticated UI pass with UUID mapping from real `vehicles` rows.

## Setup
1. Apply Stage 1–4 SQL in dependency order on a disposable/local Supabase project.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in local environment.
3. Create a real passenger/driver account; assign police/admin roles only through trusted provisioning.
4. Import adapter functions only from an authenticated UI flow. Never expose service-role keys in Vite/browser variables.
5. Test with anon, passenger, driver, police, and admin accounts.

## Test checklist
- [ ] `npm run build` succeeds.
- [ ] Existing demo QR lookup and demo inspection logging work without any Stage 5 imports.
- [ ] Secure QR adapter rejects empty, malformed, and legacy plate-number inputs.
- [ ] Valid token calls verification RPC; unknown/revoked token returns no matching record.
- [ ] No Supabase configuration/session gives clear errors, not silent fake success.
- [ ] Driver/passenger cannot issue tokens or record secure inspections.
- [ ] Police/admin can issue/rotate QR token and record inspection.
- [ ] History reads are restricted by database RLS.
- [ ] No client-supplied officer ID is accepted.
