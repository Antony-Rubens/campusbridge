-- Phase 1, migration 3: remove or secure unsafe functions.
-- Status: NOT APPLIED. Review first, then run in Supabase.
--
-- Functions found in public:
--   - advance_batch_semester(uuid): SECURITY DEFINER, no auth check. Any user
--     could call it via RPC and change any batch. Kept, now restricted to
--     system_admin. The app does not call it (admin page does this itself).
--   - mark_certificate_file_deleted(uuid): SECURITY DEFINER, no auth check.
--     Any user could call it for any certificate. Kept, now restricted to
--     system_admin or the student's faculty coordinator.
--   - calculate_suggested_points(...): broken legacy function that reads
--     columns that do not exist in ktu_rules. Not used by the app. Dropped.
--   - handle_new_user(): trigger on auth.users. Same logic, now with a fixed
--     search_path (security hardening).
--   - get_my_role(), get_my_coordinator_id(), set_updated_at(),
--     create_activity_summary(): trigger/helper functions. Left as is, except
--     get_my_role and get_my_coordinator_id which are hardened in migration 1.

-- 1. advance_batch_semester: add admin check
create or replace function public.advance_batch_semester(batch_uuid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_sem int;
begin
  if public.get_my_role() is distinct from 'system_admin' then
    raise exception 'Only system admins can advance a batch';
  end if;

  select semester into current_sem
  from public.batches
  where id = batch_uuid;

  if current_sem is null then
    raise exception 'Batch not found';
  end if;

  if current_sem >= 8 then
    update public.batches set is_graduated = true where id = batch_uuid;
  else
    update public.batches set semester = semester + 1 where id = batch_uuid;
    update public.profiles set semester = semester + 1 where batch_id = batch_uuid;
    update public.communities
      set name = (select name from public.batches where id = batch_uuid)
      where batch_id = batch_uuid and type = 'class';
  end if;
end;
$$;

revoke all on function public.advance_batch_semester(uuid) from public, anon;
grant execute on function public.advance_batch_semester(uuid) to authenticated;

-- 2. mark_certificate_file_deleted: allow owner's faculty coordinator or admin
create or replace function public.mark_certificate_file_deleted(cert_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cert_owner uuid;
begin
  select profile_id into cert_owner
  from public.certificates
  where id = cert_id;

  if cert_owner is null then
    raise exception 'Certificate not found';
  end if;

  if not (
    public.get_my_role() = 'system_admin'
    or exists (
      select 1
      from public.profiles s
      where s.id = cert_owner
        and s.faculty_coordinator_id = auth.uid()
    )
  ) then
    raise exception 'Not allowed to delete this certificate file';
  end if;

  update public.certificates
  set file_path = null, file_deleted = true
  where id = cert_id;
end;
$$;

revoke all on function public.mark_certificate_file_deleted(uuid) from public, anon;
grant execute on function public.mark_certificate_file_deleted(uuid) to authenticated;

-- 3. Drop the broken legacy point calculator
drop function if exists public.calculate_suggested_points(uuid, text, text, text);

-- 4. Hardening: fixed search_path for the auth trigger function
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;
