# Stage 3: Police review and permit workflow

Requires Stage 1 identity roles, existing ride portal migration, and Stage 2 vehicle/document metadata.

## Trusted RPCs
- `ps05_review_driver(uuid, decision, remarks)`: police/admin only; verifies license and insurance validity before approval; disables online availability while review status changes.
- `ps05_review_vehicle(uuid, decision, remarks)`: police/admin only; approval requires verified driver and current license/insurance; mirrors approved/rejected/suspended status to the legacy secure driver profile.
- `ps05_review_driver_document(uuid, decision, remarks)`: police/admin only; expired documents cannot be approved.
- `ps05_review_night_permit(uuid, decision, remarks)`: police/admin only; approval requires verified driver, approved vehicle, and a current requested validity date; syncs permit status to driver profile.
- Review events are written from the privileged workflow, while direct client writes are revoked for review-controlled tables.

## Apply
Review on disposable/local Supabase first. Apply after Stage 1 + ride portal migration + Stage 2. Do not run against hosted production without backup and explicit project-owner approval.

## Current limitations
- This provides secure decision functions, not a police dashboard/UI yet.
- Role authorization is based on `user_roles`; admin/police must be provisioned through trusted SQL/admin tooling.
- Private document Storage upload/access policies are a separate deployment step.
- Existing demo role switching is not authentication and cannot call these privileged RPCs.
