# Stage 2 Vehicle/Document Migration Checks

Before hosted rollout, validate on disposable/local Supabase:

- [ ] Stage 1 and ride portal migrations applied in documented order.
- [ ] Stage 2 SQL executes twice without duplicate rows or errors.
- [ ] Every existing `driver_profiles` row has exactly one `vehicles` row.
- [ ] Vehicle number, type, RC number and status match the source profile.
- [ ] Existing non-empty document paths are represented in `driver_documents`; blank paths are not inserted.
- [ ] No source driver_profiles or legacy drivers records were deleted or modified by backfill.
- [ ] Authenticated driver can read only own vehicle/document metadata.
- [ ] Driver cannot read another driver's metadata by guessing UUID.
- [ ] Assigned police/admin can read and update review fields; passenger/driver cannot.
- [ ] Driver cannot insert, update, or delete review-history events.
- [ ] Anonymous access is denied for all three new tables.
- [ ] Existing NewAuto demo navigation, fare calculator, QR verification, grievance, permit and ride portal still work.
- [ ] `npm run build` succeeds after any later frontend integration.

Note: SQL policy behavior should be tested with Supabase Auth sessions and role rows; SQL Editor owner access bypasses RLS.
