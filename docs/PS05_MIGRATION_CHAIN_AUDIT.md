# PS-05 Migration Chain Audit — Stage 14 review

**Branch:** `integration/ps5-feature-upgrade`  
**Scope:** Static inspection of the checked-in base schema and Stage 1–13 migrations.  
**Status:** Audit findings and test harness authored; SQL has not been executed in PostgreSQL/Supabase.

## Recommended migration order

1. `schema.sql` — legacy/demo schema only; see production warning below.
2. `ride_portal_migration.sql` — normalized ride portal base tables.
3. Stage 1 — identity and canonical role table.
4. Stage 2 — normalized vehicle/document/review-history tables and `ps05_has_role`.
5. Stage 3 — police/admin review RPCs and permit fields.
6. Stage 4 — choose exactly one QR/inspection variant. Do not apply both.
7. Stage 7 — canonical role checks on ride portal policies.
8. Stage 8 — secure ride/offer RPCs and direct-write revocation.
9. Stage 9 — privacy-limited driver dispatch listing.
10. Stage 10 — safe passenger-decline driver release.
11. Stage 11 — QR schema/RPC normalization; rotate/reissue QR tokens afterward.
12. Stage 12 — night-permit checks on dispatch and offer acceptance.
13. Stage 13 — India-time fare and coordinate validation, plus night permit enforcement on offer creation.

Stages 5 and 6 are frontend/auth code changes, not SQL migrations. Apply migrations in a disposable project first and confirm each step against actual existing schema.

## Confirmed source-level observations

- The secure ride portal uses `driver_profiles`, `fare_config`, `night_permits`, `ride_requests`, and `ride_offers` from the base ride portal migration.
- Stage 8 revokes direct client ride/offer writes and exposes controlled RPCs.
- Stages 9, 12 and 13 keep dispatch details limited and recheck driver/night permit eligibility at relevant server RPC entry points.
- Stage 11 aligns QR verification and inspection history with the frontend adapter's expected RPC and field names. QR token values must be reissued after the normalization migration.
- Stages 1–3 use canonical database role rows for secure review RPC authorization. Public self-assignment is restricted to driver/passenger; police/admin provisioning remains trusted.
- The original `schema.sql` is explicitly a demo schema and has broad `using(true)` / `with check(true)` policies on legacy `drivers`, `inspections`, and `grievances`. Do not treat these policies as production authentication or private data access control. A production deployment needs a separate, reviewed policy set; preserve demo behavior only in demo environment.

## Items requiring live validation (not claims of confirmed defects)

1. **Fresh install and upgrade paths:** Test both Stage 4 variants separately, followed by Stage 11; never run both variants in one database.
2. **QR extension availability:** Stage 11 calls `digest()`; confirm the Supabase `pgcrypto` extension and its schema/search path are available. Verify issue, hash lookup, rotation, revoke and anonymous-safe result shape.
3. **Legacy inspection history:** Stage 11 creates `police_inspection_records` if missing but does not copy rows from the alternate `ps05_inspection_records`; decide and test any required migration.
4. **Role/RLS/grants:** Exercise anon, passenger, driver, police, admin and database-owner access; test table privileges in addition to RLS policies.
5. **Race conditions:** Two drivers accepting one ride simultaneously must yield exactly one assigned driver/accepted offer. Verify row-lock ordering and rollback behavior.
6. **Passenger decline and driver release:** Test online/offline, approved/unapproved, expired documents, current night permit and another active ride.
7. **Night boundary/timezone:** Run with database session timezone UTC; test configured night start/end, India-local permit expiry, and fare snapshots.
8. **Coordinates and distance:** Test null/partial/out-of-range coordinate inputs. Production must not trust passenger-provided route distance; validate it with a trusted route service.
9. **Driver registration/document lifecycle:** Test pending insert, private storage permissions, document resubmission/review, driver/vehicle approval, permit apply/review/revoke, and prevent self-approval through both table and RPC paths.
10. **Frontend/demo boundary:** Secure adapter is not wired into demo UI; role selector and localStorage workflows remain mock/demo only. Confirm UI clearly labels this before presenting secure backend as integrated.

## Stop-ship criteria

Do not apply to hosted production or mark the backend secure/live until:
- a disposable database applies the full intended migration chain cleanly;
- the pgTAP contract tests pass;
- role-negative, direct-write, QR, night-permit, ride-state and concurrent-acceptance tests pass;
- private document storage and legacy demo policies have been separately reviewed;
- secure adapter is integrated and browser end-to-end flows are tested, or scope is clearly presented as backend foundation only.

## Validation limitations

Static file inspection and test authoring only. No local PostgreSQL/Supabase runtime was available to execute migrations or tests. Hosted Supabase remains unchanged.
