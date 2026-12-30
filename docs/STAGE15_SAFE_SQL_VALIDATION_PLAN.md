# Stage 15 — Safe validation plan and environment status

This follow-up records what was checked and what is required to execute the SQL chain without risking the hackathon demo or any live data.

## Environment check
- GitHub Actions frontend build on the latest audit commit completed successfully (run #42).
- This execution environment has Node/npm, but no `psql`, PostgreSQL server, Docker, or Supabase CLI detected.
- No Supabase project credentials or database URL are available in this chat environment.
- Therefore a real migration run, pgTAP execution, RLS simulation, or concurrency test cannot honestly be reported as completed here.

## Safe execution policy
- Do not use the existing hosted/demo Supabase project as a migration test target.
- Create a separate disposable Supabase project or local Supabase stack.
- Use a separate test project URL and anon/publishable key only; never paste service-role keys into browser code, GitHub Actions logs, or chat.
- Keep the project empty of real user/driver documents. Use synthetic test accounts and fake data.
- Snapshot/export schema before each test series. Recreate the disposable database between alternate Stage 4 variants.
- Apply the documented chain in order, capture every SQL error, and stop at the first failed migration rather than continuing over a partial schema.
- Run pgTAP and authenticated negative tests before considering any live rollout.

## Next hands-on test sequence
1. Confirm the disposable Supabase project is distinct from demo/production.
2. Apply base ride portal migration, Stage 1, Stage 2, Stage 3.
3. Choose one Stage 4 QR variant only.
4. Apply Stages 7–13 in order.
5. Run `supabase/tests/ps05_security_contract.pgtap.sql`.
6. Test each role against table writes and RPC calls: anonymous, passenger, driver, police, admin.
7. Test QR issue/verify/rotate/revoke and inspection history.
8. Test ride request, driver offer, acceptance, passenger confirm/decline, cancel and progress.
9. Use two separate driver sessions to race on one ride; assert exactly one accepted assignment.
10. Test night permit boundaries and document expiry while database session timezone is UTC.
11. Record actual output and defects in the audit report. Do not mark tests passed without captured results.

## Current status
Build CI: passed. SQL migration execution: not run. pgTAP: not run. Hosted database: unchanged.
