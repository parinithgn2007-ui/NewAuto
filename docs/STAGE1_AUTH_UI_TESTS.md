# Stage 1 Auth UI Smoke Tests

Run only after applying `supabase/20261230_stage1_identity_roles.sql` to a disposable/test Supabase project and configuring local public Supabase URL + publishable key.

## Build and startup
- `npm install`
- `npm run build`
- `npm run dev`
- Existing homepage, role preview buttons, dashboards, fare calculator, QR, permits, grievances and ride portal still work without signing in.

## Auth panel
- Render `AuthPanel` in a test route/story only; do not replace demo role navigation yet.
- Sign up as Passenger with valid email/password.
- Confirm profile row auto-creates; role row should be passenger after session/RPC.
- Repeat as Driver and confirm driver role.
- Try invalid role value admin/police against RPC: must fail.
- Sign in and sign out; session should persist/clear.
- Enable email confirmation in Supabase and test: signup may return user but no session, so role RPC runs after confirmed sign-in in the next auth flow update.
- Verify wrong password and network errors are shown without app crash.

## Authorization
- User A cannot read/update User B profile.
- User A cannot read User B role row.
- Client cannot insert/update/delete roles directly.
- Police/admin role assignment only via trusted SQL/admin process.
- Check existing legacy policies separately before storing sensitive driver documents or evidence.
