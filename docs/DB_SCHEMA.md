# CampusBridge – Database Schema

Last updated: December 2026

This document describes the database tables and roles that the frontend code uses.

> **Status:** derived from the TypeScript types in `frontend/lib/supabase.ts` and the
> queries in `frontend/app`. It is not yet confirmed against the live database.
> Run `docs/db/inspect.sql` in the Supabase SQL Editor to get the real schema,
> keys, RLS policies, functions and triggers. Update this file after that check.

---

## How the app talks to the database

- There is **no custom backend server**. The app uses Supabase directly.
- Browser pages use the Supabase anon key (`frontend/lib/supabase.ts`).
- Server code (`frontend/proxy.ts` route guard and `frontend/app/auth/callback/route.ts`)
  uses `@supabase/ssr` with the same anon key and user cookies.
- Supabase Auth uses Google OAuth.
- Certificate files are stored in the Supabase Storage bucket `certificates`.

Because all browser queries use the anon key, **Row Level Security (RLS) in Supabase
is the main access control**. RLS policies are not in this repo yet.

---

## Tables used by the code

### 1. `departments`
- `id` (uuid, PK)
- `name` (text)
- `code` (text) — short code used by the CSV user import (for example `CSE`)
- `created_at` (timestamptz)

### 2. `batches`
A class batch with a KTU scheme and semester.
- `id` (uuid, PK)
- `name` (text) — for example `CSE S1 2024-28`
- `department_id` (uuid, FK → `departments.id`)
- `semester` (int) — 1..8
- `scheme` (text) — `2019` or `2024`
- `academic_year` (text)
- `faculty_coordinator_id` (uuid, FK → `profiles.id`, nullable)
- `is_graduated` (boolean)
- `created_at` (timestamptz)

### 3. `profiles`
One row per user, linked to Supabase Auth.
- `id` (uuid, PK) — auth user id
- `full_name` (text)
- `email` (text, unique)
- `role` (text) — `student` | `faculty` | `system_admin`
- `department_id` (uuid, FK → `departments.id`, nullable)
- `batch_id` (uuid, FK → `batches.id`, nullable)
- `roll_number` (text, nullable)
- `semester` (int, nullable)
- `scheme` (text, nullable) — `2019` or `2024`
- `faculty_coordinator_id` (uuid, FK → `profiles.id`, nullable)
- `skills` (text[])
- `interests` (text[])
- `github_url` (text, nullable)
- `linkedin_url` (text, nullable)
- `avatar_url` (text, nullable)
- `is_profile_complete` (boolean)
- `created_at` (timestamptz)

Note: the login callback matches a pre-created profile by `email` and updates its
`id` to the real auth user id. The admin CSV import can create profiles before the
user first logs in.

### 4. `communities`
- `id` (uuid, PK)
- `name` (text)
- `description` (text, nullable)
- `type` (text) — `class` | `general`
- `category` (text, nullable) — `Technical` | `Cultural` | `Sports` | `Social` | `Professional`
- `banner_index` (int)
- `department_id` (uuid, FK → `departments.id`, nullable)
- `batch_id` (uuid, FK → `batches.id`, nullable)
- `created_by` (uuid, FK → `profiles.id`, nullable)
- `faculty_advisor_id` (uuid, FK → `profiles.id`, nullable)
- `status` (text) — `pending` | `approved` | `rejected`
- `is_active` (boolean)
- `created_at` (timestamptz)

A class batch auto-creates one class community (`type = 'class'`, same `batch_id`).

### 5. `community_members`
- `community_id` (uuid, FK → `communities.id`)
- `profile_id` (uuid, FK → `profiles.id`)
- `role` (text) — `admin` | `member`
- `joined_at` (timestamptz)

Community admin is this table's `role = 'admin'`. It is not a `profiles.role` value.

### 6. `announcements`
- `id` (uuid, PK)
- `community_id` (uuid, FK → `communities.id`)
- `title` (text)
- `content` (text)
- `created_by` (uuid, FK → `profiles.id`, nullable)
- `is_pinned` (boolean)
- `expires_at` (timestamptz, nullable)
- `created_at` (timestamptz)

### 7. `events`
- `id` (uuid, PK)
- `community_id` (uuid, FK → `communities.id`)
- `title` (text)
- `description` (text, nullable)
- `event_date` (timestamptz)
- `registration_deadline` (timestamptz, nullable)
- `venue` (text, nullable)
- `ktu_category` (text, nullable)
- `activity_level` (text, nullable) — `college` | `zonal` | `state` | `national` | `international`
- `suggested_points` (int)
- `max_participants` (int, nullable)
- `banner_index` (int)
- `created_by` (uuid, FK → `profiles.id`, nullable)
- `created_at` (timestamptz)

### 8. `event_registrations`
Used to register a student for an event.
- `event_id` (uuid, FK → `events.id`)
- `profile_id` (uuid, FK → `profiles.id`)

Other columns are not used by the code. Confirm in the live database.

### 9. `certificates`
A student certificate submission.
- `id` (uuid, PK)
- `profile_id` (uuid, FK → `profiles.id`)
- `title` (text)
- `scheme` (text) — `2019` or `2024`
- `group_number` (int, nullable) — 2024 scheme
- `segment` (text, nullable) — 2019 scheme
- `sub_activity_code` (text, nullable)
- `sub_activity_name` (text, nullable)
- `event_level` (text, nullable) — `college` | `zonal` | `state` | `national` | `international`
- `achievement_type` (text, nullable)
- `file_path` (text, nullable) — object path in the `certificates` bucket
- `file_deleted` (boolean)
- `status` (text) — `pending` | `approved` | `rejected`
- `suggested_points` (int) — points calculated by the app at upload
- `awarded_points` (int, nullable) — points set by faculty on review
- `faculty_remarks` (text, nullable)
- `reviewed_by` (uuid, FK → `profiles.id`, nullable)
- `reviewed_at` (timestamptz, nullable)
- `created_at` (timestamptz)

### 10. `ktu_rules`
KTU activity point rules. Read by the upload page, admin rules pages and the
calculation engine.
- `id` (uuid, PK)
- `scheme` (text) — `2019` or `2024`
- `group_number` (int, nullable) — 2024 scheme groups 1..3
- `segment` (text, nullable) — 2019 scheme segments (for example `1-national`)
- `sub_activity_code` (text)
- `sub_activity_name` (text)
- `points_l1`, `points_l2`, `points_l3`, `points_l4`, `points_l5` (int)
- `points_fixed` (int)
- `points_tier_1`, `points_tier_2`, `points_tier_3` (int)
- `has_participation` (boolean)
- `has_winner_single` (boolean)
- `has_winner_group` (boolean)
- `winner_first_add`, `winner_second_add`, `winner_third_add` (int)
- `max_points` (int)
- `notes` (text, nullable)
- `created_at` (timestamptz)

The rule set for `2019` and `2024` must exist in this table. The code supports
only these two scheme values.

### 11. `activity_point_records`
One approved record per approved certificate.
- `id` (uuid, PK)
- `profile_id` (uuid, FK → `profiles.id`)
- `certificate_id` (uuid, FK → `certificates.id`)
- `group_number` (int, nullable)
- `segment` (text, nullable)
- `sub_activity_code` (text, nullable)
- `event_level` (text, nullable)
- `achievement_type` (text, nullable)
- `awarded_points` (int)
- `scheme` (text) — `2019` or `2024`
- `approved_by` (uuid, FK → `profiles.id`, nullable)
- `created_at` (timestamptz)

Student point totals are calculated from these records by the app.
`profiles.activity_points_total` is not used by the current code.

### 12. `notifications`
- `id` (uuid, PK)
- `profile_id` (uuid, FK → `profiles.id`)
- `type` (text) — `scout_invite` | `certificate_approved` | `certificate_rejected` | `community_approved` | `community_rejected` | `event_reminder` | `general`
- `title` (text)
- `body` (text, nullable)
- `is_read` (boolean)
- `related_id` (uuid, nullable)
- `created_at` (timestamptz)

### 13. `scout_invites`
A community admin invites a student to join or join an event.
- `id` (uuid, PK)
- `community_id` (uuid, FK → `communities.id`)
- `event_id` (uuid, FK → `events.id`, nullable)
- `invited_by` (uuid, FK → `profiles.id`)
- `invited_profile_id` (uuid, FK → `profiles.id`)
- `message` (text, nullable)
- `status` (text) — `pending` | `accepted` | `ignored`
- `created_at` (timestamptz)

---

## Storage

- Bucket: `certificates` (private; the app shows files with signed URLs)
- Path used by the upload page: `{profile_id}/{...}` under the bucket
- Policies for this bucket must be checked in the Supabase dashboard
  (see query 8 in `docs/db/inspect.sql`).

---

## Roles and access

| Role | Where it is stored | Access |
|------|--------------------|--------|
| `student` | `profiles.role` | Dashboard, communities, events, upload certificates, own points |
| `faculty` | `profiles.role` | `/faculty/*`, review certificates of own students |
| `system_admin` | `profiles.role` | `/admin/*` |
| community admin | `community_members.role` | Manage own community: announcements, events, members, scout |

`frontend/proxy.ts` checks `profiles.role` for `/admin` and `/faculty` routes.
Other access control must come from Supabase RLS policies.

---

## Not in this repo yet

- SQL migrations / table creation scripts
- RLS policies and storage policies
- Database functions and triggers
- Confirmed column types, defaults and keys from the live database

Add these after running `docs/db/inspect.sql`. Then this file becomes the
authoritative schema reference.
