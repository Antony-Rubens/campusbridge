# CampusBridge

CampusBridge is a web app for college communities, events and KTU activity points.
Students join communities, find events and upload certificates.
Faculty coordinators review the certificates and award points.
System admins manage departments, batches, users and KTU rules.

KTU Mini Project. The app is built with Next.js and Supabase.

---

## Features

- **Login with Google** through Supabase Auth.
- **Role-based access** for `student`, `faculty` and `system_admin`.
- **Profile** with department, batch, semester, roll number, skills and links.
- **Communities** with members, admins, announcements and faculty advisors.
- **Events** with registration, venue, KTU category and level.
- **Certificates** with file upload to Supabase Storage.
- **Activity points** for KTU schemes 2019 and 2024, with a calculation engine in `frontend/lib/activityPoints.ts` and category limits.
- **Faculty review** to approve or reject certificates.
- **Admin pages** for departments, batches, users, KTU rules and reports.
- **Notifications** for certificate results, community status and scout invites.
- **Scouting** to invite students with matching skills.
- **Dark and light theme**.

---

## Tech Stack

| Part | Tool |
|------|------|
| Framework | Next.js 16.1.6 (App Router) |
| UI | React 19.2.3, Tailwind CSS v4 |
| Language | TypeScript |
| Backend and database | Supabase (PostgreSQL, Auth, Storage) |
| Auth client | `@supabase/ssr` |
| Database client | `@supabase/supabase-js` |

There is no separate backend server.
The app reads and writes Supabase directly from the browser with the anon key and from the Next.js server code in `frontend/proxy.ts` and `frontend/app/auth/callback/route.ts`.

---

## Project Structure

```
campusbridge/
├── README.md
├── docs/
│   ├── DB_SCHEMA.md        # old MVP schema notes (outdated)
│   └── MVP_SCOPE.md        # old MVP scope notes (outdated)
└── frontend/
    ├── app/                # pages and routes
    ├── components/         # shared UI
    ├── lib/
    │   ├── supabase.ts     # types, client, constants
    │   └── activityPoints.ts
    ├── proxy.ts            # route guard
    └── package.json
```

---

## How to Run Locally

### 1. Requirements

- Node.js 20 or newer
- npm
- A Supabase project

### 2. Install packages

```bash
cd frontend
npm install
```

### 3. Add environment variables

Copy `frontend/.env.example` to `frontend/.env.local` and fill in the values:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

You can find both values in the Supabase dashboard under **Project Settings → API**.
Do not commit this file. It is already in `.gitignore`.

### 4. Set up Supabase

- **Auth:** enable the Google provider and add the redirect URL:
  `http://localhost:3000/auth/callback`
- **Storage:** create a bucket named `certificates`.
- **Database:** the repo has no SQL migration files.
  Create the tables that the code uses, and check the Row Level Security (RLS) policies in the dashboard.

Tables used by the frontend:

`profiles`, `departments`, `batches`, `communities`, `community_members`,
`announcements`, `events`, `event_registrations`, `certificates`,
`ktu_rules`, `activity_point_records`, `notifications`, `scout_invites`.

Roles:

- `profiles.role`: `student`, `faculty` or `system_admin`.
- Community admin is a value in `community_members.role` (`admin` or `member`).

### 5. Start the app

```bash
npm run dev
```

Open `http://localhost:3000`.

### 6. Build and start production

```bash
npm run build
npm run start
```

---

## Main Routes

| Route | Who | Purpose |
|-------|-----|---------|
| `/` | Public | Pick a role and continue with Google |
| `/register-details` | New user | Complete the profile |
| `/dashboard` | User | Home page |
| `/communities` | User | Community list and create |
| `/communities/[id]` | User | Community page, events, announcements |
| `/communities/[id]/manage` | Community admin | Members and announcements |
| `/communities/[id]/scout` | Community admin | Invite students by skill |
| `/discover` | User | Search events |
| `/certificates` | Student | Own certificates |
| `/certificates/upload` | Student | Upload a certificate |
| `/activity-points` | Student | Points total and records |
| `/notifications` | User | Notifications and invites |
| `/profile` | User | Edit own profile |
| `/faculty` | Faculty | Review pending certificates |
| `/faculty/students` | Faculty | Assigned students |
| `/admin` | System admin | Overview |
| `/admin/departments` | System admin | Departments |
| `/admin/batches` | System admin | Batches |
| `/admin/users` | System admin | Users and CSV import |
| `/admin/ktu-rules` | System admin | KTU rules |
| `/admin/ktu-rules/reports` | System admin | Rule reports |

`frontend/proxy.ts` protects all routes:

- No login → redirect to `/`.
- Profile not complete → redirect to `/register-details`.
- `/admin/*` needs `system_admin`.
- `/faculty/*` needs `faculty` or `system_admin`.

---

## Workflow for the Team

- Keep `main` stable. It must always run.
- Make a branch for each task, for example `feature/login-page`.
- Make small commits with clear messages.
- Merge into `main` through a Pull Request.

---

## Login Notes

- Only Google sign-in is active now. There is no magic-link login.
- The role cards on `/` are only a guide for the user.
  The real role comes from `profiles.role` in the database after login.
- New accounts need a profile row. Admins can create profiles with the CSV import on `/admin/users`.

---

## Known Gaps

- No SQL migrations for a fresh DB yet. The real schema, RLS policies, functions and gaps are listed in `docs/DB_SCHEMA.md`.
- Phase 1 DB fixes are applied: RLS is on for all tables, policies and constraints fixed, unsafe functions secured. See `supabase/README.md`.
- Phase 2 is in the code: server Supabase client (`frontend/lib/supabase/server.ts`), server guards for `/admin` and `/faculty`, checked admin API routes under `frontend/app/api/admin/users/`, and input checks in `frontend/lib/validation.ts`.
- Phase 2 DB file `supabase/migrations/20261226000001_allow_pending_profiles.sql` is applied. Admin CSV import now works for new emails (pending profile, linked on first login).
- Still open: no baseline migration for a fresh DB; unused legacy tables/functions remain.
- Deploy steps for your own Vercel project are in `docs/DEPLOY.md`.
- `docs/db/inspect.sql` holds the read-only inspection queries.
- Faculty approval recalculates points. There is no field to override points by hand.
- No automated tests or CI yet.
