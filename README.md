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


## Secure account mode (PS-05 backend)

The **Secure Account** navigation tab uses Supabase Auth for real passenger/driver account registration and sign-in. It is separate from the legacy demo role selector and browser-local mock workflows.

- Demo role switching is for presentation/testing only; it does not grant database privileges or police/admin authority.
- Public signup supports passenger/citizen or driver only. Police/admin accounts must be provisioned by authorized staff.
- Secure account mode requires the PS-05 migration chain to be applied to your own test Supabase project and the public frontend environment values below.
- Never place a Supabase service-role secret in frontend environment variables or commit secrets to GitHub.

Create a local `.env.local` (ignored by Git) containing only the public project URL and publishable key:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Then restart Vite after changing environment variables. If the backend is not configured, the original demo portal remains available; secure sign-in displays the configuration error instead of silently treating demo users as real accounts.
