# Stage 2: Vehicle and document review foundation

Branch: `integration/ps5-feature-upgrade`

## Added
- `vehicles`: normalized vehicle record linked 1:1 to the existing `driver_profiles`.
- `driver_documents`: document type, private Storage path, validity, and review status metadata. No file bytes or public URLs are stored.
- `driver_review_events`: append-only review history for driver/vehicle/document decisions.
- `ps05_has_role(text)`: role lookup against Stage 1 `user_roles`, not editable client metadata.
- Backfill copies existing driver profile vehicle/document path metadata into new tables without deleting or rewriting source records.

## Apply order
1. Back up and review the hosted Supabase project.
2. Apply Stage 1 identity/roles migration.
3. Apply existing `ride_portal_migration.sql` (if not already applied).
4. Apply `20261230_stage2_vehicle_documents.sql` in SQL Editor.
5. Inspect row counts and compare new vehicle/document metadata against existing `driver_profiles`.
6. Do not enable file upload until a private Storage bucket and object-level Storage RLS policies are configured.

## Safety notes
- This migration is additive and does not touch legacy `drivers`, inspections, grievances, ride requests, or fare configuration.
- Drivers can read their own vehicle/document metadata. Police/admin roles assigned in `user_roles` can read and review records.
- Review history is client read-only; privileged event writing should be added through audited server-side RPCs in the next stage.
- This does not make the existing demo role selector secure and does not change current frontend runtime.
- Do not apply to production until validated against a disposable/local Supabase instance.
