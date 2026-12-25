# CampusBridge – Database Schema (verified)

Last updated: December 2026
Checked against the live Supabase project `xqwfruznuwqkfmbbjhuk` (the project in `frontend/.env.local`).

> **Phase 1 applied on 2026-12-25.** RLS is now on for all tables. The policy,
> constraint and function fixes are in `supabase/migrations/`. The sections below
> marked "as found" describe the pre-fix inspection. For the current policy set,
> read the migrations and `supabase/README.md`.

This file is the reference for the real database. It comes from read-only catalog queries
(see `docs/db/inspect.sql`).

---

## How the app talks to the database

- No separate backend server. Supabase is the backend (Postgres, Auth, Storage).
- Browser pages use the Supabase anon key (`frontend/lib/supabase.ts`).
- Server code (`frontend/proxy.ts`, `frontend/app/auth/callback/route.ts`) uses `@supabase/ssr` with user cookies.
- Auth: Google OAuth through Supabase Auth.
- Files: private Storage bucket `certificates` (5 MB limit, `application/pdf` only). The app reads files with signed URLs.
- Because all browser queries use the anon key, **RLS policies are the access control**.

---

## Tables (16 in `public`)

All tables use `extensions.uuid_generate_v4()` or `gen_random_uuid()` for `id` unless noted.
`created_at` is `timestamptz default now()` on all tables that have it.

### 1. `profiles`
- `id` uuid PK, FK → `auth.users.id` ON DELETE CASCADE
  (Phase 2 file `20261226000001_allow_pending_profiles.sql` dropped this FK on
  2026-12-26 so admin CSV import can create pending profiles before first login)
- `full_name` text NOT NULL default `''`
- `email` text NOT NULL default `''`, UNIQUE
- `role` text NOT NULL default `'student'`, CHECK `student | faculty | system_admin`
- `department_id` uuid FK → `departments` (SET NULL)
- `batch_id` uuid FK → `batches` (SET NULL)
- `roll_number` text
- `semester` int, CHECK 1..8
- `scheme` text, CHECK `2019 | 2024`
- `faculty_coordinator_id` uuid FK → `profiles` (SET NULL)
- `skills` text[] default `{}`
- `interests` text[] default `{}`
- `github_url`, `linkedin_url`, `avatar_url` text
- `is_profile_complete` boolean default false
- `phone` text (not used by the app)
- `created_at` timestamptz
- RLS: **on**
- Triggers: `on_auth_user_created` on `auth.users` runs `handle_new_user()` and inserts `(id, email)`.
  Phase 2 file changes it to move a pending profile with the same email to the new auth user id.

### 2. `departments`
- `id` uuid PK
- `name` text NOT NULL
- `code` text NOT NULL, UNIQUE
- `created_at` timestamptz
- RLS: **on**

### 3. `batches`
- `id` uuid PK
- `name` text NOT NULL
- `department_id` uuid NOT NULL FK → `departments` (CASCADE)
- `semester` int NOT NULL, CHECK 1..8
- `scheme` text NOT NULL, **CHECK `2019 | 2025`** (see mismatch below)
- `academic_year` text NOT NULL
- `faculty_coordinator_id` uuid FK → `profiles` (SET NULL)
- `is_graduated` boolean default false
- `created_at` timestamptz
- RLS: **on**

### 4. `communities`
- `id` uuid PK
- `name` text NOT NULL
- `description` text
- `type` text NOT NULL, CHECK `class | general`
- `category` text, CHECK `Technical | Cultural | Sports | Social | Professional`
- `banner_index` int default 0
- `department_id` uuid FK → `departments` (SET NULL)
- `batch_id` uuid FK → `batches` (CASCADE)
- `created_by` uuid FK → `profiles` (SET NULL)
- `faculty_advisor_id` uuid FK → `profiles` (SET NULL)
- `status` text NOT NULL default `'pending'`, CHECK `pending | approved | rejected`
- `is_active` boolean default true
- `created_at` timestamptz
- RLS: **on**

### 5. `community_members`
- `community_id` uuid NOT NULL FK → `communities` (CASCADE)
- `profile_id` uuid NOT NULL FK → `profiles` (CASCADE)
- `role` text NOT NULL default `'member'`, CHECK `member | admin`
- `joined_at` timestamptz
- PK `(community_id, profile_id)`
- RLS: **on**

### 6. `announcements`
- `id` uuid PK
- `community_id` uuid NOT NULL FK → `communities` (CASCADE)
- `title` text NOT NULL
- `content` text NOT NULL
- `created_by` uuid FK → `profiles` (SET NULL)
- `is_pinned` boolean default **true**
- `expires_at` timestamptz
- `created_at` timestamptz
- RLS: **on**

### 7. `events`
- `id` uuid PK
- `community_id` uuid NOT NULL FK → `communities` (CASCADE)
- `title` text NOT NULL
- `description` text
- `event_date` date NOT NULL
- `registration_deadline` date
- `venue` text
- `ktu_category` text
- `activity_level` text, **CHECK `college | university | national | international`** (see mismatch below)
- `suggested_points` int default 0
- `max_participants` int
- `banner_index` int default 0
- `created_by` uuid FK → `profiles` (SET NULL)
- `created_at` timestamptz
- RLS: **on**

### 8. `event_registrations`
- `event_id` uuid NOT NULL FK → `events` (CASCADE)
- `profile_id` uuid NOT NULL FK → `profiles` (CASCADE)
- `registered_at` timestamptz
- PK `(event_id, profile_id)`
- RLS: **on**

### 9. `certificates`
- `id` uuid PK
- `profile_id` uuid NOT NULL FK → `profiles` (CASCADE)
- `title` text NOT NULL
- `activity_category` text (legacy, not used by app)
- `activity_level` text (legacy; CHECK `college | university | national | international`)
- `file_path` text
- `file_deleted` boolean default false
- `status` text NOT NULL default `'pending'`, CHECK `pending | approved | rejected`
- `suggested_points` int default 0
- `awarded_points` int
- `faculty_remarks` text
- `reviewed_by` uuid FK → `profiles` (SET NULL)
- `reviewed_at` timestamptz
- `created_at` timestamptz
- `scheme` text default `'2024'`
- `group_number` int
- `segment` text
- `sub_activity_code` text
- `sub_activity_name` text
- `event_level` text, CHECK `college | zonal | state | national | international`
- `achievement_type` text, CHECK `participation | winner_single | winner_group | fixed | tier_1 | tier_2 | tier_3 | first_prize | second_prize | third_prize`
- RLS: **on** since Phase 1 (was off). Policies: select own/coordinator/admin, insert own pending, update coordinator/admin.

### 10. `ktu_rules`
- `id` uuid PK
- `scheme` text NOT NULL, CHECK `2019 | 2024`
- `group_number` int (2024 scheme)
- `segment` text (2019 scheme)
- `sub_activity_code` text NOT NULL
- `sub_activity_name` text NOT NULL
- `points_l1`..`points_l5` int default 0
- `points_fixed` int default 0
- `points_tier_1`..`points_tier_3` int default 0
- `has_participation` boolean default true
- `has_winner_single`, `has_winner_group` boolean default false
- `winner_first_add`, `winner_second_add`, `winner_third_add` int default 0
- `max_points` int NOT NULL
- `notes` text
- `created_at` timestamptz
- RLS: **on** since Phase 1 (was off, no policies). Policies: select for authenticated; insert/update/delete for system_admin.
- Data: 35 rules for `2019` (6 segments), 63 rules for `2024` (3 groups)

### 11. `activity_point_records`
- `id` uuid PK
- `profile_id` uuid NOT NULL FK → `profiles` (CASCADE)
- `certificate_id` uuid NOT NULL FK → `certificates` (CASCADE)
- `category` text (legacy, not used by app)
- `scheme` text NOT NULL, CHECK `2019 | 2024`
- `awarded_points` int NOT NULL
- `attempt_number` int NOT NULL default 1
- `approved_by` uuid FK → `profiles` (SET NULL)
- `created_at` timestamptz
- `group_number` int, `segment` text, `sub_activity_code` text, `event_level` text, `achievement_type` text
- RLS: **on** since Phase 1 (was off). Policies kept: `apt_select` and `apt_insert`; legacy open policy removed.

### 12. `notifications`
- `id` uuid PK
- `profile_id` uuid NOT NULL FK → `profiles` (CASCADE)
- `type` text NOT NULL, CHECK `scout_invite | certificate_approved | certificate_rejected | community_approved | community_rejected | event_reminder | general`
- `title` text NOT NULL
- `body` text
- `is_read` boolean default false
- `related_id` uuid
- `created_at` timestamptz
- RLS: **on**

### 13. `scout_invites`
- `id` uuid PK
- `community_id` uuid NOT NULL FK → `communities` (CASCADE)
- `event_id` uuid FK → `events` (SET NULL)
- `invited_by` uuid NOT NULL FK → `profiles` (CASCADE)
- `invited_profile_id` uuid NOT NULL FK → `profiles` (CASCADE)
- `message` text
- `status` text default `'pending'`, CHECK `pending | accepted | ignored`
- `created_at` timestamptz
- UNIQUE `(community_id, invited_profile_id)`
- RLS: **on**

### 14. `activity_point_summary` (not used by app)
- `id` uuid PK, `profile_id` uuid UNIQUE, `total_points` int default 0, `max_allowed` int default 100, `last_updated` timestamptz
- RLS: **on**, no policies

### 15. `audit_log` (not used by app)
- `id` uuid PK, `action` text NOT NULL, `performed_by` uuid, `target_profile` uuid, `details` jsonb, `created_at` timestamptz
- RLS: **on**, no policies

### 16. `faculty_coordinator_requests` (not used by app)
- `id` uuid PK, `community_id` uuid, `faculty_id` uuid, `status` text default `'pending'`, `message` text, `reviewed_by` uuid, `created_at` timestamptz, `updated_at` timestamptz
- UNIQUE `(community_id, faculty_id)`
- RLS: **on**, no policies

---

## Current data (counts)

- `batches`: 1 row scheme `2019`, 2 rows scheme `2025`
- `certificates`: 11 rows scheme `2019`, 3 rows scheme `2024`
- `profiles`: 6 rows scheme `2019`, 1 row `2024`, 6 rows NULL
- `ktu_rules`: 35 rows `2019`, 63 rows `2024`

---

## RLS policies (as found)

### Tables with RLS enabled

| Table | Policies |
|-------|----------|
| profiles | `profiles_select` SELECT true; `profiles_update_own` UPDATE true/true; `profiles_upsert_admin` UPDATE own id or admin; `profiles_insert_admin` INSERT admin only |
| departments | `departments_select` SELECT true; `departments_write_admin` ALL admin |
| batches | `batches_select` SELECT true; `batches_write_admin` ALL admin |
| communities | `communities_select` SELECT true; `communities_insert` INSERT own `created_by`; `communities_update_admin_or_owner` UPDATE owner, admin, or community admin |
| community_members | `community_members_select` SELECT true; `community_members_insert` INSERT own profile; `community_members_update` UPDATE community admin or system admin; `community_members_delete` DELETE own row or community admin |
| announcements | `announcements_select` SELECT true; `announcements_write` ALL community admin or system admin |
| events | `events_select` SELECT true; `events_write` ALL community admin or system admin |
| event_registrations | Two duplicate sets: `event_reg_select` / `Allow authenticated reads on event_registrations` SELECT true; `event_reg_insert` / `Allow users to register` INSERT own; `event_reg_delete` / `Allow users to unregister` DELETE own |
| notifications | `notifications_select` SELECT own; `notifications_insert` INSERT true (any user, any profile); `notifications_update` UPDATE own |
| scout_invites | `scout_invites_select` SELECT invited or inviter; `scout_invites_insert` INSERT own `invited_by`; `scout_invites_update` UPDATE invited student |
| activity_point_summary, audit_log, faculty_coordinator_requests | none |

### Tables with RLS disabled (as found before Phase 1)

- `certificates`
- `activity_point_records`
- `ktu_rules`

These three tables were open to anon/authenticated API calls. Phase 1 turned RLS
on for all three and added the missing policies.

---

## Storage bucket `certificates`

- Private, 5 MB limit, MIME types: `application/pdf`
- Policies on `storage.objects`:
  - `cert_upload` INSERT (public role): folder must be `auth.uid()`
  - `cert_view` SELECT (public role): owner folder, system admin, or faculty of that student
  - `cert_delete` DELETE (public role): owner folder, faculty, or system admin
  - `Allow authenticated uploads ..._0` INSERT: any authenticated user, any path under bucket
  - `Allow authenticated uploads ..._1` SELECT: any authenticated user can read all objects in the bucket
- The two `Allow authenticated uploads` policies are too open. The `cert_*` policies already cover the app.

---

## Functions in `public`

| Function | Notes |
|----------|-------|
| `handle_new_user()` | Trigger on `auth.users` insert; creates `profiles` row `(id, email)`. Works. |
| `get_my_role()` | Returns own role; SECURITY DEFINER. |
| `get_my_coordinator_id()` | Returns own `faculty_coordinator_id`; SECURITY DEFINER. |
| `set_updated_at()` | Trigger function; **no trigger attached**. |
| `create_activity_summary()` | Trigger function; **no trigger attached**. |
| `advance_batch_semester(uuid)` | SECURITY DEFINER, **no auth check**; any user can call it via RPC. Not used by the app (the admin page does this from the browser). |
| `mark_certificate_file_deleted(uuid)` | SECURITY DEFINER, **no auth check**; any user can mark any certificate file deleted. |
| `calculate_suggested_points(uuid, text, text, text)` | **Broken**: reads columns that do not exist in `ktu_rules` (`base_points`, `max_points_per_category`, `category`, `level`, `attempt_2_multiplier`, `attempt_3_multiplier`). Not used by the app. |

Trigger list: only `on_auth_user_created` on `auth.users`.

---

## Problems found (Phase 1: fixed and applied on 2026-12-25)

All 11 items below were fixed in `supabase/migrations/`. Verified by 46 SQL policy
tests (all passed). See `supabase/README.md`.

1. **RLS off** on `certificates`, `activity_point_records`, `ktu_rules`. Any anon-key client can read and write them.
2. `profiles_update_own`: UPDATE qual and check are `true`. Any logged-in user can update **any** profile, including setting their own `role` to `system_admin`. Critical.
3. `community_members_update` / `community_members_delete`: subquery uses `cm.community_id = cm.community_id` (always true, not linked to the target row). Any community admin can change or delete members of **any** community.
4. `activity_point_records`: policy `Allow faculty to insert point records` is `ALL` with `true` for any authenticated user. Remove it; keep `apt_insert` and `apt_select`.
5. `certificates`: `certificates_update` lets a student update their own certificate (including `status`, `awarded_points`). `Faculty can update any certificate` lets any faculty update any certificate, not only own students. Duplicate insert policies.
6. `batches.scheme` CHECK allows `2019 | 2025`, but the app now writes `2024`. Batch create with `2024` fails. 2 existing batches use `2025`, which has no `ktu_rules` rows, so they get 0 points.
7. `events.activity_level` CHECK allows `college | university | national | international`, but the app offers `college | zonal | state | national | international`. Creating an event with `zonal` or `state` fails.
8. Unused legacy functions: `calculate_suggested_points` (broken), `advance_batch_semester` and `mark_certificate_file_deleted` (unsafe, SECURITY DEFINER with no auth check). Unused tables: `activity_point_summary`, `audit_log`, `faculty_coordinator_requests`.
9. Storage policies `Allow authenticated uploads ..._0/_1` are too open (any authenticated user can read all certificate files).
10. `notifications_insert` allows any authenticated user to insert a notification for any profile.
11. Duplicate policies on `event_registrations` and `certificates`.

---

## Notes

- SQL migrations are not in the repo yet. Phase 1 will add them under `supabase/migrations/` from this verified schema.
- The app never uses `profiles.activity_points_total` (the column does not exist).
- `certificates.activity_category` and `activity_level` are legacy columns; the app uses `group_number`, `segment`, `sub_activity_code`, `event_level`, `achievement_type`.
