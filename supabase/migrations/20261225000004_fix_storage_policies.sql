-- Phase 1, migration 4: fix Storage policies for the certificates bucket.
-- Status: NOT APPLIED. Review first, then run in Supabase.
--
-- Two problems found in the live project:
--
-- 1. The app uploads files with object path "certificates/<user-id>/<file>"
--    (frontend/app/certificates/upload/page.tsx uses
--    `certificates/${user.id}/${Date.now()}.${ext}` inside the bucket).
--    So storage.foldername(name)[1] is 'certificates', not the user id.
--    The existing cert_upload / cert_view / cert_delete policies check
--    foldername[1] = auth.uid(), so they never match.
--    Result: the app works only because of the two loose policies
--    "Allow authenticated uploads ?_0" (INSERT) and "..._1" (SELECT) that let
--    any logged-in user upload to and read every file in the bucket.
--
-- 2. Those two loose policies are too open. Any logged-in user can read all
--    certificate files in the bucket.
--
-- Fix: rewrite cert_upload / cert_view / cert_delete so they accept both path
-- shapes (<user-id>/<file> and certificates/<user-id>/<file>), then drop the
-- loose "Allow authenticated uploads ..." policies.
-- The app UI does not change. Current files stay reachable.

-- Upload: own folder only
drop policy if exists "cert_upload" on storage.objects;
create policy "cert_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'certificates'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        (storage.foldername(name))[1] = 'certificates'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

-- Read: own file, system admin, or the faculty coordinator of that student
drop policy if exists "cert_view" on storage.objects;
create policy "cert_view" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'certificates'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        (storage.foldername(name))[1] = 'certificates'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or public.get_my_role() = 'system_admin'
      or (
        public.get_my_role() = 'faculty'
        and exists (
          select 1
          from public.profiles p
          where p.faculty_coordinator_id = auth.uid()
            and p.id::text = case
              when (storage.foldername(name))[1] = 'certificates'
                then (storage.foldername(name))[2]
              else (storage.foldername(name))[1]
            end
        )
      )
    )
  );

-- Delete: own file, system admin, or the faculty coordinator of that student
drop policy if exists "cert_delete" on storage.objects;
create policy "cert_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'certificates'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        (storage.foldername(name))[1] = 'certificates'
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or public.get_my_role() = 'system_admin'
      or exists (
        select 1
        from public.profiles p
        where p.faculty_coordinator_id = auth.uid()
          and p.id::text = case
            when (storage.foldername(name))[1] = 'certificates'
              then (storage.foldername(name))[2]
            else (storage.foldername(name))[1]
          end
      )
    )
  );

-- Drop the loose "Allow authenticated uploads ..." policies (names vary by project)
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'Allow authenticated uploads%'
  loop
    execute format('drop policy if exists %I on storage.objects', pol.policyname);
  end loop;
end
$$;
