-- NewAuto / PS-05 Stage 17: allow multiple QR token versions per vehicle
-- Stage 11 added token_version but the alternate Stage 4 schema retained a UNIQUE(vehicle_id)
-- constraint. That constraint blocks rotation because the RPC inserts a new version after
-- deactivating the old token. Remove only that redundant constraint; retain version uniqueness.

begin;
alter table public.vehicle_qr_tokens drop constraint if exists vehicle_qr_tokens_vehicle_id_key;
create unique index if not exists vehicle_qr_tokens_vehicle_version_unique
  on public.vehicle_qr_tokens(vehicle_id,token_version);
commit;
