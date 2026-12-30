# Stage 5 frontend adapter smoke tests

Run only after Stage 1–4 migrations are applied to a disposable/local Supabase environment.

## Static/non-regression
- [ ] Run `npm run build`.
- [ ] Existing app launches and role demo selector still works.
- [ ] Existing QR screen accepts legacy plate lookup as demo mode.
- [ ] Existing inspection form logs to legacy demo storage as before.
- [ ] New secure adapter is not automatically invoked from demo role state.

## Secure backend calls
- [ ] `extractQrToken` extracts UUID from raw token and supported URL query; rejects arbitrary text/plate numbers.
- [ ] QR verification returns only safe fields and null for no match.
- [ ] Token issuance requires live session and police/admin role.
- [ ] Inspection submission requires live session and police/admin role.
- [ ] Inspection history requires live session and police/admin role and respects RLS.
- [ ] Anonymous/passenger/driver calls fail authorization.
- [ ] Police/admin calls succeed when DB role is provisioned.
- [ ] Server-side RPC rejects spoofed/invalid values regardless of frontend checks.
