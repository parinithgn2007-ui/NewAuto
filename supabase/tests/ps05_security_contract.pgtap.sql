-- PS-05 migration-chain security contract checks (pgTAP)
-- Run only after the complete intended migration chain in a disposable Supabase database.
-- These are schema/grant contract tests, not substitutes for authenticated end-to-end tests.
begin;
create extension if not exists pgtap;

select plan(14);

select has_table('public','profiles','identity profiles table exists');
select has_table('public','user_roles','canonical role table exists');
select has_table('public','vehicles','normalized vehicle table exists');
select has_table('public','driver_documents','document metadata table exists');
select has_table('public','driver_review_events','review history table exists');
select has_table('public','vehicle_qr_tokens','QR registry exists');
select has_table('public','police_inspection_records','adapter-compatible inspection history exists');
select has_table('public','ride_requests','ride request table exists');
select has_table('public','ride_offers','ride offer table exists');

select has_function('public','ps05_assign_public_role',array['text'],'public role assignment RPC exists');
select has_function('public','ps05_create_ride_request',array['text','text','text','text','numeric','double precision','double precision','double precision','double precision'],'secure passenger ride request RPC exists');
select has_function('public','ps05_list_available_ride_requests',array[]::text[],'privacy-limited dispatch RPC exists');
select has_function('public','ps05_respond_ride_offer',array['uuid','text'],'offer response RPC exists');
select has_function('public','ps05_verify_vehicle_qr',array['uuid'],'adapter QR verification RPC exists');

select * from finish();
rollback;
