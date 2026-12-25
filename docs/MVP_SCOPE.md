# CampusBridge – Current Scope

Last updated: December 2026

This document describes what the app does today. It replaces the old February 2026
MVP scope, which listed an Express API that was never built.

---

## Objective

Students showcase activities and earn KTU activity points. Communities host events.
Faculty coordinators validate certificates and award points. Admins manage the
platform data.

---

## Roles

### 1. Student
- Logs in with Google (Supabase Auth)
- Completes and edits own profile (department, batch, semester, roll number, skills, links)
- Joins and leaves communities, registers for events
- Uploads certificates with a file, a KTU rule and event level
- Views own certificates, activity point records and totals

### 2. Faculty Coordinator
- Reviews pending certificate submissions for own students
- Approves or rejects; points are recalculated on approval
- Views own students and a student detail page
- Note: manual point override is not built yet

### 3. Community Admin
- Set in `community_members.role = 'admin'`
- Manages members, announcements and events for the community
- Invites students by skills (scouting)
- Receives and answers invites

### 4. System Admin
- Set in `profiles.role = 'system_admin'` (not self-assignable)
- Manages departments, batches, users (including CSV import)
- Views and edits KTU rules for 2019 and 2024 schemes
- Views KTU rule reports
- Approves or rejects communities listed under admin communities

---

## Features built

### Auth and profile
- Google OAuth through Supabase; callback at `/auth/callback`
- Profile is matched by auth id, then by email for admin-created profiles
- Incomplete profiles are sent to `/register-details`
- `frontend/proxy.ts` guards all routes and checks role for `/admin` and `/faculty`

### Communities
- Create general community; class communities are auto-created per batch
- Admin approval status: pending, approved, rejected
- Members list, join/leave, admin management
- Announcements with pin and delete

### Events
- Create under a community; registration deadline, venue, KTU category and level
- Discover page with search
- Event detail page with register and unregister

### Certificates and activity points
- Upload certificate file to Storage bucket `certificates`
- 2019 and 2024 scheme rule selection and point calculation
- Category/group limits enforced in `frontend/lib/activityPoints.ts` (2019 target 100, 2024 target 120, 40 per group)
- Faculty approve / reject with remarks
- Approve creates an `activity_point_records` row and a notification
- Student activity point totals are calculated from approved records

### Notifications and scouting
- In-app notifications for certificate results, community status, scout invites
- Scout page invites students by skills
- Invite accept adds the student to the community

### Admin
- Overview counts
- Departments, batches (with semester advance and graduation), users and CSV user import
- KTU rules editor and reports
- Community approval page

### UI
- Dark and light theme
- Landing page role cards (guide only; the DB role controls access)

---

## Architecture

- **Frontend:** Next.js 16.1.6 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Backend:** Supabase (PostgreSQL, Auth, Storage). No custom API server.
- **Data access:** Supabase client from the browser (anon key); `@supabase/ssr` on the server for the route guard and auth callback.
- **Route protection:** `frontend/proxy.ts`
- **Point logic:** `frontend/lib/activityPoints.ts`
- **Types:** `frontend/lib/supabase.ts`
- **Schema reference:** `docs/DB_SCHEMA.md`
- **DB inspection queries:** `docs/db/inspect.sql`

There are no `/api` routes and no Express backend.

---

## Routes

| Route | Who | Purpose |
|-------|-----|---------|
| `/` | Public | Role picker and Google login |
| `/register-details` | New user | Complete profile |
| `/dashboard` | User | Home |
| `/communities` | User | Community list and create |
| `/communities/[id]` | User | Community page, events, announcements |
| `/communities/[id]/manage` | Community admin | Members and announcements |
| `/communities/[id]/scout` | Community admin | Invite students |
| `/communities/create` | User | Create a community |
| `/communities/[id]/events/create` | Community admin | Create event |
| `/communities/[id]/events/[eventId]` | User | Event detail and register |
| `/discover` | User | Event search |
| `/certificates` | Student | Own certificates |
| `/certificates/upload` | Student | Upload a certificate |
| `/activity-points` | Student | Points total and records |
| `/notifications` | User | Notifications and invites |
| `/profile` | User | Edit profile |
| `/faculty` | Faculty | Review pending certificates |
| `/faculty/students` | Faculty | Assigned students |
| `/faculty/students/[studentid]` | Faculty | Student detail |
| `/admin` | System admin | Overview |
| `/admin/departments` | System admin | Departments |
| `/admin/batches` | System admin | Batches |
| `/admin/users` | System admin | Users and CSV import |
| `/admin/communities` | System admin | Community approval |
| `/admin/ktu-rules` | System admin | KTU rules editor |
| `/admin/ktu-rules/reports` | System admin | KTU rule reports |

---

## Not built yet / known gaps

- SQL migrations, RLS policies, functions and triggers are not in the repo; they live in Supabase. Run `docs/db/inspect.sql` to capture them.
- Faculty manual point override field is missing.
- `profiles.activity_points_total` is not updated; totals are calculated in the app.
- CSV user import matches batches by department and semester only, not by academic year.
- No automated tests or CI yet.
- All browser reads/writes use the anon key, so data safety depends on RLS policies.

---

## Success criteria

- Fresh user can log in and reach the dashboard
- Profile exists once per user
- Student can submit a certificate and see it as pending
- Faculty can approve it and the student sees updated points
- Admin can manage departments, batches, users and KTU rules
