-- NewAuto / PS-05 Stage 16: private driver document storage + metadata lifecycle
-- Apply after Stages 1-3 on a disposable Supabase project first.
-- This migration creates the private bucket and authenticated owner/reviewer access policies.
-- It does not expose files publicly or modify legacy demo uploads.

begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('ps05-driver-documents','ps05-driver-documents',false,10485760,array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set
  public=false,
  file_size_limit=10485760,
  allowed_mime_types=array['image/jpeg','image/png','application/pdf'];

drop policy if exists "PS05 driver upload own private documents" on storage.objects;
create policy "PS05 driver upload own private documents"
on storage.objects for insert to authenticated
with check (
  bucket_id='ps05-driver-documents'
  and (storage.foldername(name))[1]=auth.uid()::text
  and public.ps05_has_role('driver')
);

drop policy if exists "PS05 owner or reviewer read private documents" on storage.objects;
create policy "PS05 owner or reviewer read private documents"
on storage.objects for select to authenticated
using (
  bucket_id='ps05-driver-documents'
  and (
    (storage.foldername(name))[1]=auth.uid()::text
    or public.ps05_has_role('police')
    or public.ps05_has_role('admin')
  )
);

drop policy if exists "PS05 driver submit own document metadata" on public.driver_documents;
create policy "PS05 driver submit own document metadata"
on public.driver_documents for insert to authenticated
with check (
  public.ps05_has_role('driver')
  and driver_profile_id in (select id from public.driver_profiles where user_id=auth.uid())
  and (vehicle_id is null or vehicle_id in (select id from public.vehicles where driver_profile_id in (select id from public.driver_profiles where user_id=auth.uid())))
  and status='PENDING'
);

drop policy if exists "PS05 driver delete own pending documents" on storage.objects;
create policy "PS05 driver delete own private documents"
on storage.objects for delete to authenticated
using (
  bucket_id='ps05-driver-documents'
  and (storage.foldername(name))[1]=auth.uid()::text
  and public.ps05_has_role('driver')
);

commit;
