# Stage 6: Email-confirmation role completion

## What changed
- Signup now stores the selected public role as `requested_role` in Supabase Auth user metadata.
- When a confirmed user signs in, the auth service checks the canonical `user_roles` table.
- If no role exists yet, it calls `ps05_assign_public_role` for the saved `driver` or `passenger` request.
- The database RPC remains the authority and its allow-list must reject police/admin. The frontend never assigns enforcement roles.
- Existing users with a role are not overwritten.

## Test on a disposable Supabase project
1. Apply Stage 1 SQL and configure email/password with email confirmation enabled.
2. Create a passenger account; verify signup reports that confirmation is needed and no active session is assumed.
3. Confirm email, sign in, and verify exactly one passenger role appears in `user_roles`.
4. Repeat for driver.
5. Create a test police/admin account by trusted provisioning; ensure sign-in does not add or replace its role.
6. Try changing `requested_role` metadata to `admin` and sign in without an existing role; the RPC must reject it.
7. Confirm role lookup and profile RLS still restrict access to the authenticated user's own records.

## Safety
This change only modifies the isolated auth service on `integration/ps5-feature-upgrade`. It does not wire auth into the existing demo role switcher, apply SQL to hosted Supabase, or change main.
