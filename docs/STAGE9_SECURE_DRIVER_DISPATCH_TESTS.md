# Stage 9 driver dispatch — test checklist

- [ ] Unauthenticated caller fails.
- [ ] Passenger, police, and admin roles cannot call the driver dispatch listing.
- [ ] Pending/unverified driver cannot list requests.
- [ ] Driver with pending/rejected/suspended vehicle cannot list requests.
- [ ] Driver with expired license or insurance cannot list requests.
- [ ] Offline or unavailable driver cannot list requests.
- [ ] Eligible driver sees only non-expired unassigned REQUESTED/OFFERED_TO_DRIVER rides.
- [ ] Driver does not see a ride after creating an offer on it.
- [ ] Returned columns do not include passenger name, phone, auth ID, or precise coordinates.
- [ ] Result limit is 50 and order is oldest request first.
- [ ] RLS and RPC execute grants are checked in a disposable Supabase project.
