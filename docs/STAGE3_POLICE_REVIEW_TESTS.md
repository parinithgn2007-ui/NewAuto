# Stage 3 Police Review / Permit Checks

Run against local or disposable Supabase with real Auth sessions and assigned roles.

- [ ] Migration applies after Stage 1 and Stage 2 and can be re-run safely.
- [ ] Passenger/driver/anonymous attempts to call each review RPC fail.
- [ ] Police/admin can review only existing driver, vehicle, document and permit records.
- [ ] Invalid decision strings are rejected.
- [ ] Driver approval with expired license/insurance fails.
- [ ] Vehicle approval when driver is not VERIFIED or license/insurance expired fails.
- [ ] Document approval after valid_until fails.
- [ ] Night permit approval for unverified driver, unapproved vehicle, or expired requested date fails.
- [ ] Rejection/suspension turns driver online and available flags off.
- [ ] Review status, actor, timestamp, and remarks persist.
- [ ] Review events are inserted and cannot be directly modified by client roles.
- [ ] Direct authenticated writes to review-controlled tables are denied.
- [ ] Existing demo site remains unchanged and works offline.
- [ ] Build succeeds after later frontend integration.
