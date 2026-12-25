-- Phase 2, migration 1: let admins create pending profiles by CSV import.
-- Status: APPLIED to project xqwfruznuwqkfmbbjhuk on 2026-12-26.
-- Verified: FK removed, handle_new_user updated, link logic tested and rolled back.
--
-- Problem: the admin CSV import inserts a new profile with a generated UUID.
-- profiles.id has a FK to auth.users.id, so the insert fails for any email that
-- has not signed in yet.
--
-- Fix:
--   1. Drop the FK profiles.id -> auth.users.id. A pending profile can now
--      exist before the first Google login.
--   2. handle_new_user(): when a new auth user signs in and a pending profile
--      with the same email exists, move that profile to the new auth user id
--      (keeps role, name, batch and so on). Otherwise insert a fresh row as
--      before.
--
-- No table data is changed by this file.

-- 1. Drop the foreign key on profiles.id that points to auth.users.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'f'
      and confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end
$$;

-- 2. Link a pending profile to the new auth user, or insert a new one.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pending_id uuid;
begin
  select p.id into pending_id
  from public.profiles p
  where lower(p.email) = lower(new.email)
    and p.id <> new.id
  limit 1;

  if pending_id is not null then
    update public.profiles
    set id = new.id,
        email = new.email
    where id = pending_id;
  else
    insert into public.profiles (id, email)
    values (new.id, new.email)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;
