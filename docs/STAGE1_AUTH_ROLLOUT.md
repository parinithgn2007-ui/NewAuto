# Stage 1 Identity/Auth Rollout (Safe, Additive)

## What this branch adds
- `supabase/20261230_stage1_identity_roles.sql`: additive `profiles` and `user_roles` tables, auth-user profile trigger, RLS, and a constrained public-role RPC.
- `src/lib/authService.js`: isolated Supabase Auth helpers for sign-up, sign-in, sign-out, session restore, auth-change subscription and role lookup.

## What it deliberately does NOT do
- Does not edit the current App.jsx, Navbar.jsx, or dashboard components.
- Does not change the demo role switcher or any existing ride/fare/QR/grievance workflow.
- Does not touch or delete legacy drivers, inspections, grievances, ride tables or existing policies.
- Does not apply SQL to the hosted Supabase project automatically.
- Does not allow self-registration as police/admin.
- Does not contain a Supabase service-role key.

This is a foundation layer only. The current site should behave exactly as before until the SQL is reviewed/applied and the real auth UI is added in a later tested change.

## Apply only after database backup/review
1. Confirm the correct Supabase project and take a schema/data backup.
2. Review the SQL in `supabase/20261230_stage1_identity_roles.sql`.
3. Run it in Supabase SQL Editor.
4. In Authentication settings, confirm email/password signup and decide whether email confirmation is enabled.
5. Create a test passenger account through Supabase Auth, then verify a profile row is created.
6. Once a session exists, call `ps05_assign_public_role('passenger')` from the client. Confirm the role row is created.
7. Confirm the RPC rejects `admin` and `police` self-assignment.
8. Confirm an authenticated user can only select/update their own profile and read their own role.
9. Do not enable production workflows based on the demo role selector; role-gated UI and table/RPC authorization are a separate next step.

## Local code checks
- Existing website: `npm run dev`
- Production compile: `npm run build`
- The new auth service is isolated and not imported by the running app yet, so it cannot alter the existing app startup path.
