# Shivamogga Prepaid Auto & Traffic Police Management System (PS-05)

A civic-tech web application built with **React**, **Vite**, **Tailwind CSS**, **lucide-react**, **qrcode.react**, and **@supabase/supabase-js** for managing prepaid auto stands, fare receipts, QR vehicle verification, night-duty permits, and citizen grievances in Shivamogga (KA-14).

## Features

1. **Sticky Role Switcher & Demo Controls**: Instantly toggle between **Citizen / Passenger**, **Traffic Police Officer**, and **Admin / Senior Officer**, or reset seed data with **Reset Demo**.
2. **Dashboard**: KPI cards (`Registered Drivers`, `Active Night Permits`, `Pending / Expired`, `Open Grievances`), 5 Shivamogga prepaid auto stands (`KSRTC Bus Stand`, `Railway Station`, `Gopi Circle`, `McGann Hospital`, `Kuvempu University Gate`), and a recent field inspections table.
3. **Prepaid Fare Calculator**: Stand selector, destination input with quick-pick landmarks, distance slider, Night Hours (`+25% surcharge`) toggle, and **Generate Digital Trip Receipt** with clean `window.print()` PDF styling.
4. **QR Verification**: Real scannable QR code per vehicle (`qrcode.react`) supporting URL deep-links (`?tab=verify&vehicle=KA-14-...`). Citizen mode displays `"ಪ್ರೀಪೇಯ್ಡ್ ಆಟೋ ಪರಿಶೀಲನೆ"`, vehicle number, driver name, and validity badges while hiding private details. Police/Admin mode reveals licence, phone, stand details, inspection history, and an inline inspection/violation logging form.
5. **Night-Duty Permits**: Driver registry with filters, Approve/Revoke actions (Police/Admin only), and a **Register New Driver** form.
6. **Grievances**: Public complaint form with keyword auto-categorization (`"extra"` / `"overcharge"` → `Overcharging`, `"rash"` / `"unsafe"` → `Unsafe Driving`) and complaint list with Officer/Admin **Mark Resolved** workflow.

## Getting Started

```bash
npm install
npm run dev
```

## Optional Supabase Setup

The app automatically falls back to `src/data/mockData.js` (persisted in `localStorage`) if `.env.local` is absent, unreachable, or has empty tables.

To connect a live Supabase project:
1. Copy `.env.local.example` to `.env.local` (already listed in `.gitignore`).
2. Fill in:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
3. Run `supabase/schema.sql` in the Supabase SQL Editor to create the `drivers`, `inspections`, and `grievances` tables.


## Secure account and live PS-05 tools

The **Secure Account** tab uses Supabase Auth for passenger/driver registration and sign-in. **Secure Live Tools** wires real secure QR verification/issue-rotate, police inspection recording/history, passenger ride requests/confirmation, driver dispatch/offers and ride progress. **Secure Police Review** provides live driver, vehicle, document and night-permit queues. These are separate from the legacy demo role selector and browser-local workflows.

- Demo role switching is for presentation/testing only; it does not grant database privileges or police/admin authority.
- Public signup supports passenger/citizen or driver only. Police/admin accounts must be provisioned by authorized staff.
- Secure mode requires the PS-05 migration chain and private storage policy to be applied to your own test Supabase project, plus the public frontend environment values below.
- Driver document upload stores the file in a private bucket and creates pending metadata for review; police/admin can view via short-lived signed URLs.
- QR token issue/rotation and secure inspection/ride actions use authenticated RPCs. QR verification returns limited public approval information only.
- The real backend remains separate from the local demo. Do not present live mode as validated until authenticated role-based browser tests pass.
- Apply migrations in the documented order: base ride portal, Stage 1, 2, 3, one compatible Stage 4 only, Stages 7–13, Stage 14 privilege hardening, Stage 15 private storage, driver vehicle insert fix, Stage 16 storage+document metadata policy, Stage 17 QR rotation constraint fix. Do not apply both incompatible Stage 4 variants.
- Never place a Supabase service-role secret in frontend environment variables or commit secrets to GitHub.

Create a local `.env.local` (ignored by Git) containing only the public project URL and publishable key:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Then restart Vite after changing environment variables. If the backend is not configured, the original demo portal remains available; secure sign-in displays the configuration error instead of silently treating demo users as real accounts.
