# Stage 4 test checklist

Use a disposable Supabase project with the ordered migrations, real test accounts and synthetic driver/vehicle records only.

- [ ] Police/admin issues QR token for existing vehicle.
- [ ] Stored token is hash-only; raw token is returned once to authorized issuer.
- [ ] Valid approved vehicle token returns plate/type/status and no personal details.
- [ ] Invalid-format, random, revoked, pending, rejected or suspended tokens fail verification.
- [ ] Issuing a replacement deactivates prior token; new token verifies.
- [ ] Driver/passenger cannot issue or rotate a QR token.
- [ ] Anonymous QR verification works and returns only limited fields.
- [ ] Police/admin records Passed, Warning and Violation inspections.
- [ ] Violation without type fails; negative fine fails.
- [ ] Driver/passenger cannot record an inspection.
- [ ] Direct client INSERT/UPDATE/DELETE to QR registry and inspection ledger is denied.
- [ ] RLS limits inspection history to police/admin.
- [ ] Existing app build, QR demo page, inspection form, legacy table, fare calculator and localStorage remain unchanged.
