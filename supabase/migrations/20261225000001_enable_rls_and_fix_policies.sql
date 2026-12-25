-- Phase 1, migration 1: enable RLS on the open tables and fix unsafe policies.
-- Source: docs/DB_SCHEMA.md (verified live project xqwfruznuwqkfmbbjhuk).
-- Status: NOT APPLIED. Review first, then run in Supabase.
-- This file changes policies and grants only. No table data is changed.

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER, fixed search_path)
-- They read the caller's role from the JWT with auth.uid().
-- Using helpers avoids RLS recursion when policies check profiles or
-- community_members.
-- ---------------------------------------------------------------------------

create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.get_my_coordinator_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select faculty_coordinator_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_community_admin(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.community_members cm
    where cm.community_id = p_community_id
      and cm.profile_id = auth.uid()
      and cm.role = 'admin'
  )
$$;

revoke all on function public.get_my_role() from public, anon;
revoke all on function public.get_my_coordinator_id() from public, anon;
revoke all on function public.is_community_admin(uuid) from public, anon;
grant execute on function public.get_my_role() to authenticated;
grant execute on function public.get_my_coordinator_id() to authenticated;
grant execute on function public.is_community_admin(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- Old bug: profiles_update_own had USING true / WITH CHECK true, so any user
-- could edit any profile and change their own role to system_admin.
-- New rules:
--   - user can update own row, but cannot change role
--   - system_admin can update any row (including role)
--   - only system_admin can insert (admin CSV import)
-- profiles_select stays as is (authenticated read).
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_upsert_admin" on public.profiles;
drop policy if exists "profiles_insert_admin" on public.profiles;

create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.get_my_role());

create policy "profiles_update_admin" on public.profiles
  for update to authenticated
  using (public.get_my_role() = 'system_admin')
  with check (public.get_my_role() = 'system_admin');

create policy "profiles_insert_admin" on public.profiles
  for insert to authenticated
  with check (public.get_my_role() = 'system_admin');

-- ---------------------------------------------------------------------------
-- community_members
-- Old bug: update/delete policies used "cm.community_id = cm.community_id"
-- in a subquery, so any community admin could edit any community's members.
-- Also the insert policy let any user add themselves as admin of any community.
-- New rules:
--   - insert: own row as 'member', or own row as 'admin' only for a community
--     you created (community create page does this)
--   - update/delete: community admin of that community or system_admin
--   - delete: also your own row (leave community)
-- ---------------------------------------------------------------------------

drop policy if exists "community_members_insert" on public.community_members;
drop policy if exists "community_members_update" on public.community_members;
drop policy if exists "community_members_delete" on public.community_members;

create policy "community_members_insert" on public.community_members
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and (
      role = 'member'
      or exists (
        select 1
        from public.communities c
        where c.id = community_members.community_id
          and c.created_by = auth.uid()
      )
    )
  );

create policy "community_members_update" on public.community_members
  for update to authenticated
  using (
    public.is_community_admin(community_id)
    or public.get_my_role() = 'system_admin'
  )
  with check (
    public.is_community_admin(community_id)
    or public.get_my_role() = 'system_admin'
  );

create policy "community_members_delete" on public.community_members
  for delete to authenticated
  using (
    profile_id = auth.uid()
    or public.is_community_admin(community_id)
    or public.get_my_role() = 'system_admin'
  );

-- ---------------------------------------------------------------------------
-- event_registrations: remove duplicate legacy policies, keep event_reg_*
-- (select true, insert own, delete own).
-- ---------------------------------------------------------------------------

drop policy if exists "Allow authenticated reads on event_registrations" on public.event_registrations;
drop policy if exists "Allow users to register" on public.event_registrations;
drop policy if exists "Allow users to unregister" on public.event_registrations;

-- ---------------------------------------------------------------------------
-- certificates (RLS is currently OFF; it is enabled at the end of this file)
-- New rules:
--   - select: own certificate, coordinator of that student, or system_admin
--   - insert: own certificate, only in pending state with no review fields
--   - update: coordinator of that student or system_admin (faculty review)
-- Students can no longer update their own certificate. Any faculty can no
-- longer update any certificate. Duplicate insert policies are removed.
-- ---------------------------------------------------------------------------

drop policy if exists "Users can insert their own certificates" on public.certificates;
drop policy if exists "Faculty can update any certificate" on public.certificates;
drop policy if exists "certificates_select" on public.certificates;
drop policy if exists "certificates_insert" on public.certificates;
drop policy if exists "certificates_update" on public.certificates;

create policy "certificates_select" on public.certificates
  for select to authenticated
  using (
    profile_id = auth.uid()
    or public.get_my_role() = 'system_admin'
    or exists (
      select 1
      from public.profiles s
      where s.id = certificates.profile_id
        and s.faculty_coordinator_id = auth.uid()
    )
  );

create policy "certificates_insert" on public.certificates
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and status = 'pending'
    and awarded_points is null
    and reviewed_by is null
    and reviewed_at is null
  );

create policy "certificates_update" on public.certificates
  for update to authenticated
  using (
    public.get_my_role() = 'system_admin'
    or exists (
      select 1
      from public.profiles s
      where s.id = certificates.profile_id
        and s.faculty_coordinator_id = auth.uid()
    )
  )
  with check (
    public.get_my_role() = 'system_admin'
    or exists (
      select 1
      from public.profiles s
      where s.id = certificates.profile_id
        and s.faculty_coordinator_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- activity_point_records (RLS is currently OFF; enabled at the end)
-- Remove the legacy ALL policy with USING true. Keep apt_select and apt_insert
-- (own/coordinator/admin, and insert by coordinator/admin).
-- ---------------------------------------------------------------------------

drop policy if exists "Allow faculty to insert point records" on public.activity_point_records;

-- ---------------------------------------------------------------------------
-- ktu_rules (RLS is currently OFF; enabled at the end, and it has no policies)
-- New rules:
--   - select: all logged-in users (upload page needs rules for point calc)
--   - insert/update/delete: system_admin only (admin rules page)
-- ---------------------------------------------------------------------------

drop policy if exists "ktu_rules_select" on public.ktu_rules;
drop policy if exists "ktu_rules_insert" on public.ktu_rules;
drop policy if exists "ktu_rules_update" on public.ktu_rules;
drop policy if exists "ktu_rules_delete" on public.ktu_rules;

create policy "ktu_rules_select" on public.ktu_rules
  for select to authenticated
  using (true);

create policy "ktu_rules_insert" on public.ktu_rules
  for insert to authenticated
  with check (public.get_my_role() = 'system_admin');

create policy "ktu_rules_update" on public.ktu_rules
  for update to authenticated
  using (public.get_my_role() = 'system_admin')
  with check (public.get_my_role() = 'system_admin');

create policy "ktu_rules_delete" on public.ktu_rules
  for delete to authenticated
  using (public.get_my_role() = 'system_admin');

-- ---------------------------------------------------------------------------
-- notifications
-- Old policy: insert with_check true, so any user could notify any profile.
-- App insert paths:
--   - faculty -> own student (certificate_approved / certificate_rejected)
--   - system_admin -> community owner (community_approved / community_rejected)
--   - community admin -> invited student (scout_invite, related_id = community)
-- ---------------------------------------------------------------------------

drop policy if exists "notifications_insert" on public.notifications;

create policy "notifications_insert" on public.notifications
  for insert to authenticated
  with check (
    public.get_my_role() = 'system_admin'
    or profile_id = auth.uid()
    or exists (
      select 1
      from public.profiles s
      where s.id = notifications.profile_id
        and s.faculty_coordinator_id = auth.uid()
    )
    or (
      type = 'scout_invite'
      and exists (
        select 1
        from public.scout_invites si
        where si.community_id = notifications.related_id
          and si.invited_profile_id = notifications.profile_id
          and si.invited_by = auth.uid()
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Enable RLS on the three open tables.
-- Policies above are in place before this point.
-- ---------------------------------------------------------------------------

alter table public.certificates enable row level security;
alter table public.activity_point_records enable row level security;
alter table public.ktu_rules enable row level security;
