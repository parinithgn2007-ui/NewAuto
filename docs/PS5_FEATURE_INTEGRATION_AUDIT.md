# NewAuto + PS-5 Auto Management Integration Audit

**Target branch:** `integration/ps5-feature-upgrade`  
**Baseline:** NewAuto `main` at `49c12bb843632856bd373fa83b1864bfb146f526`  
**Reference repository:** `PS5-Auto-Management` main at audit time  
**Purpose:** Safely adopt compatible backend, security, workflow and operational features while preserving NewAuto's existing React 18/Vite/JavaScript frontend, role navigation, and working local demo paths.

## 1. Current NewAuto architecture

- React 18, Vite, Tailwind, JavaScript and Supabase JS client.
- Single role-switching shell in `src/App.jsx` and `src/components/Navbar.jsx`; role-specific workspaces/tabs are composed in existing components.
- Existing UI modules: dashboard, fare calculator, QR/vehicle verification, night permits, grievances/evidence upload, and driver/passenger/police ride portal.
- `src/lib/dataService.js` provides browser-local persistence plus best-effort Supabase inserts/updates for legacy `drivers`, `inspections`, and `grievances`.
- `src/lib/ridePortalService.js` has localStorage demo state and a separate authenticated RPC bridge for secure driver, ride, availability, permit and fare operations.
- Existing SQL: `supabase/schema.sql` (legacy demo tables), `ride_portal_migration.sql` (driver profiles, fare config, night permits, ride requests/offers), and `ride_portal_secure_functions.sql` (trusted ride RPCs).
- The UI has no first-party login/signup/session-role provisioning interface yet. Supabase RPC methods require a signed-in user; role selector/demo state must not be treated as secure identity.
- Current environment uses Vite public URL/publishable key; no service-role key may enter frontend code.

## 2. Reference repo architecture and maturity

The friend repo is a separate React + TypeScript application, with React Router, Supabase Auth, canonical database roles, RLS, private Storage, SQL migrations M1-M10, and Edge Function source. Its migration roadmap covers profiles/roles; drivers/vehicles/documents/review; stands/versioned fares; permits/opaque QR; bookings/offers/presence/OTP; fares/payments/disputes/cash collection; inspections/violations; grievances/emergencies/notifications; audit/document grants; trusted worker/rate-limit/idempotency support.

Important maturity caveat: its README marks M1 as applied and M2-M10 as pending/not PostgreSQL-tested; Edge Functions are source only and not deployed/runtime-tested. UPI order creation, ride completion policy, route provider, OTP delivery, QR issuer policy, external notification services and trusted worker scheduling are blocked or unconfigured. Treat its source as a design/reference—not production-proven code. Flutter mobile is docs only, not an app implementation.

## 3. Database compatibility map

| Reference concept | NewAuto current state | Integration strategy |
|---|---|---|
| `profiles` + canonical `user_roles` | No Auth/profile/role table or login UI | Add as new identity foundation; demo role switch remains clearly demo-only |
| `drivers` / `vehicles` / assignments | Legacy `drivers` plus separate `driver_profiles` | Do not overwrite legacy table; normalize into new tables with explicit migration/mapping and preserve source records |
| Driver documents and review history | Legacy form stores file names locally; secure RPC accepts storage paths | Private Storage + document metadata/review history, never persist file bytes or sensitive docs in localStorage |
| `auto_stands` + versioned fare policies | UI stand list/mock and `fare_config` singleton | Add stand and policy version tables; retain existing demo fare config while migrating carefully |
| Night permits | Legacy `drivers.night_permit` and `night_permits` | Link permits to authenticated profile and vehicle; independent review queue/status history |
| Bookings/offers/OTP | `ride_requests`, `ride_offers`; local demo rides; no secure OTP yet | Evolve ride schema through additive migration; trusted state transitions and hashed OTP |
| Payments/fare snapshots/disputes | Local estimated fare and legacy `rides` insertion path; no verified provider flow | Add separate payment/fare ledger; keep ride and payment states distinct; cash records and dispute workflow |
| Inspections/violations | `inspections` legacy table and UI | Add richer normalized inspection/violation/evidence records, then map legacy rows |
| Grievances/emergencies/notifications | `grievances` + evidence metadata; no dedicated emergency/notification tables | Add emergency reports and persistent recipient-scoped notifications without breaking existing grievance intake |
| Audit/document access grants | Not present | Add append-only audit and short-lived, inspection-scoped access grants |
| Trusted worker/rate limit/idempotency | Not present | Add server-side Edge Function/DB contracts only after local tests and deployment config are ready |

## 4. High-risk schema and policy incompatibilities

1. Reference M1 canonical role values are `admin`, `police`, `driver`, `passenger`; NewAuto currently uses UI role labels and local demo role switching. Map labels to canonical role codes in a dedicated helper, never trust local selector for authorization.
2. Reference migration SQL assumes its own M1-M10 ordering and dependencies. Do not paste its migration set into the existing hosted Supabase project.
3. NewAuto legacy policies named `Demo read/write ...` allow broad public access and are unsuitable for live personal/document data. A new security migration must replace/revoke these safely after current use and table ownership are inventoried.
4. Legacy `drivers.id` is text while the new authenticated profile/vehicle/ride identifiers are UUID. Do not cast IDs blindly; use stable mapping tables or add compatible new FK columns.
5. Existing `driver_profiles` uses user ownership and the secure RPC schema; reconcile it with reference driver/vehicle split instead of duplicating driver identity.
6. Fare rules conflict: NewAuto demo fare is ₹10 daytime / ₹20 night base, included 1.5 km and per-km ₹10/₹12, night 10 PM–6 AM, max 10 km. Reference policy describes ₹40 base + proportional fare and 30% nighttime surcharge. Keep current demo behavior unchanged until authority/team confirms which policy to adopt; make policy versioned/configurable.
7. Reference UPI final amount timing, ride completion authority, OTP delivery, routing provider, retry behavior and legal retention require policy/config decisions. Do not enable external payment or promise emergency response until configured and tested.
8. Storage buckets must be private; never add Supabase service-role/secret keys to `VITE_*` variables or client bundles.

## 5. Integration stages (additive, tested, branch-only)

- **S0 Audit/branch:** this compatibility document; main remains untouched.
- **S1 Identity/auth:** auth screens/session restoration, canonical role mapping, trusted admin bootstrap plan, and secure RLS baseline. Demo switch preserved but labeled demo mode.
- **S2 Driver/vehicle/document foundation:** normalized tables, private storage policies, profile/vehicle assignment and document review histories; compatibility mapping for existing registrations.
- **S3 Police review/permits:** independent verified-driver and night-permit queues, remarks, decision history, revoke/expiry, and corrected pending counts.
- **S4 QR and inspection:** opaque QR token hash/rotation/expiry, server-side verification, inspection/violation records, evidence access grants.
- **S5 Live ride lifecycle:** trusted route distance, driver presence, sequential offers/timeout, passenger confirmation, pickup OTP, cancellation/transition contracts.
- **S6 Fare/payment/dispute:** versioned fare snapshots, payment records, cash collection, provider payment only after credentials/webhooks and pricing policy are approved.
- **S7 Citizen safety/notifications:** emergency reports, grievance assignment/status updates, durable user-scoped notifications.
- **S8 Admin/audit/operations:** fare and stand governance, admin reports, append-only audit events, worker idempotency/rate limits.
- **S9 QA/release:** local Supabase migration validation, authorization-negative tests, component/workflow tests, build, and opt-in production configuration.

Each stage must use additive migration files, preserve existing frontend component structure, and pass build/tests before being considered ready. Hosted Supabase migrations are not applied automatically by GitHub commits.

## 6. First implementation checklist

- Keep `main` unchanged; use `integration/ps5-feature-upgrade`.
- Create a schema inventory/migration plan and tests before destructive SQL.
- Add a compatibility layer/service boundary instead of rewriting UI components.
- Keep localStorage demo workflow usable when Supabase is not configured.
- When Supabase is configured but the user is unauthenticated, show a clear auth-needed state; do not silently claim live persistence.
- Use migration review and a disposable/local Supabase stack before applying to the existing hosted project.
