# CampusBridge frontend

Next.js 16 (App Router) app for CampusBridge. See the project [README](../README.md) for full setup steps.

## Commands

```bash
npm install
npm run dev      # start on http://localhost:3000
npm run build    # production build
npm run start    # run the production build
npm run lint     # eslint
```

## Environment

Copy `.env.example` to `.env.local` and add:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Useful files

- `app/` — pages and routes
- `components/` — shared UI
- `lib/supabase.ts` — types, Supabase client, constants
- `lib/activityPoints.ts` — KTU 2019/2024 point calculation
- `proxy.ts` — login and role guard
- `app/auth/callback/route.ts` — OAuth callback and profile link
