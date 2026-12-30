# Stage 4 tests: QR verification + inspection records

## Build / non-regression
- [ ] `npm run build` succeeds.
- [ ] Existing demo QR screen still behaves as before (Stage 4 is not wired into App.jsx).
- [ ] Existing localStorage inspections, grievances, driver dashboard, fare calculator, night permits and role demo switcher remain unchanged.

## SQL tests on disposable Supabase
- [ ] Apply prerequisite migrations in documented order; then Stage 4.
- [ ] Issue token as police/admin and verify it is returned as opaque UUID only.
- [ ] Reissue token and verify old token yields no rows while new token yields limited fields.
- [ ] Driver/passenger cannot execute issue-token RPC.
- [ ] Anonymous can call verification RPC but cannot enumerate token table or inspection records.
- [ ] Unknown, revoked, or inactive token returns no rows.
- [ ] Token for pending/rejected/suspended driver or vehicle returns NOT_VALID_FOR_SERVICE.
- [ ] Approved driver + approved vehicle + active token returns VALID.
- [ ] Police/admin can record PASSED, WARNING, and VIOLATION inspections.
- [ ] VIOLATION without type, invalid result, negative fine, or nonexistent vehicle is rejected.
- [ ] Stored officer_user_id always equals auth.uid(); caller cannot supply another officer.
- [ ] Police/admin can read inspection history; driver/passenger cannot.
- [ ] Direct client INSERT/UPDATE/DELETE on inspection records and QR tokens is denied.
- [ ] Existing ride portal secure RPCs still register drivers and submit permits after Stage 3 grants are in place.
