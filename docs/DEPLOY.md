# Deploy with Vercel

This guide deploys CampusBridge from your own fork to your own Vercel project.
No approval from another Vercel team is needed.
The app is in `frontend/`, so the Vercel root directory must be `frontend`.

---

## 1. Import your fork

1. Sign in to Vercel with the GitHub account that owns the fork.
2. Open **Vercel → Add New → Project**.
3. If `your-user/campusbridge` is not in the list, click **Adjust GitHub App Permissions**.
   In GitHub, give the Vercel app access to the `campusbridge` repo. Then come back.
4. Search for `campusbridge` and click **Import**.
5. Check that the page shows the fork, branch `main` and folder `frontend`.

## 2. Set the project options

| Field | Value |
|-------|-------|
| Vercel Team | your own team (Hobby plan is enough) |
| Project Name | `campusbridge` (or any name) |
| Root Directory | `frontend` |
| Application Preset | Next.js |
| Build and Output Settings | leave the defaults |

Vercel runs `npm install` and `npm run build` (`next build`) inside `frontend/`.
Next.js 16 needs Node.js 20.9 or newer. The Vercel default for new projects is fine.

Skip the paid options, for example **Automatic code and security reviews**.
Do not add the Supabase integration on the Optional Integrations step.
The two env vars below are all the app needs.

## 3. Add the two env vars

Open **Environment Variables** and add both pairs for **Production and Preview**:

| Key | Value |
|-----|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | your Supabase project URL, for example `https://your-project.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your Supabase anon (publishable) key |

- Find both values in the Supabase dashboard under **Project Settings → API**.
  For a local run they are the same values as in `frontend/.env.local`.
- Use the URL with no slash at the end.
- The anon key is safe in a public build. Never add the service role key to Vercel.
  The app does not use it.
- These two vars are `NEXT_PUBLIC_`, so Next.js fixes them at build time.
  Add them before the first build. After a change, redeploy.
- The build fails if the vars are missing.

Then click **Create Project** and wait for the build.
Vercel creates a project and starts the first deploy.

## 4. Copy your production domain

When the deploy is ready, open the project page and copy the production domain.
It looks like `https://campusbridge-<hash>-<team>.vercel.app`.
Use this domain in the next step.

## 5. Add the redirect URL in Supabase

Google login sends the user back to `/auth/callback` on your domain.
Supabase must allow that URL first, or login fails.

1. Open the Supabase dashboard for your project.
2. Go to **Authentication → URL Configuration**.
3. Set **Site URL** to your domain:

   ```text
   https://your-new-domain.vercel.app
   ```

4. Under **Redirect URLs**, click **Add URL** and add:

   ```text
   https://your-new-domain.vercel.app/auth/callback
   ```

5. Click **Save**.

Rules for the redirect URL:

- It must match the domain of the running site, including `https://`.
- It ends with `/auth/callback`. The callback route reads the login code there.
- Do not add a slash at the end.
- Keep the old URLs in the list. If you remove `https://campusbridge-black.vercel.app/...`,
  login on the old site stops working.
- For preview deploys, add `https://your-new-domain.vercel.app/**` or the single preview
  callback URL. Preview URLs change on each deploy.

The code uses `window.location.origin`, so it works on any domain without a code change.
Only the Supabase URL list needs the new domain.

## 6. Check the deploy

1. Open `https://your-new-domain.vercel.app`.
2. Click **Continue with Google**. The Google account chooser must show.
3. Sign in with a student account. You go to `/dashboard`.
4. Sign in with a faculty account. You go to `/faculty`.
5. Sign in with a system admin account. You go to `/admin`.

The role comes from `profiles.role` in the database, not from the landing page selector.

## Problems and fixes

| Problem | Cause | Fix |
|---------|-------|-----|
| Repo not in the Import list | Vercel GitHub app has no access to the fork | **Adjust GitHub App Permissions**, add the repo |
| Build error: Supabase URL and API key are required | Env vars missing at build time | Add both vars, then redeploy |
| Login returns to `/?error=auth_failed` | Redirect URL not allowed in Supabase | Add `https://<domain>/auth/callback` under Redirect URLs |
| Login sends user to the old site | Site URL still points to the old domain | Set **Site URL** to the new domain |
| Redirect to `localhost` after login | Old `localhost` entry is first, or Site URL is wrong | Check Site URL and the Redirect URLs list |
| Vercel says "Authorization required to deploy" | The project belongs to another team | Use your own Vercel team and project, as in this guide |

## Note about the original repo

The site `campusbridge-black.vercel.app` deploys from the original repo
`Antony-Rubens/campusbridge` on another Vercel team.
A deploy from your GitHub user to that team needs a member of that team to approve it.
Your own project does not have this limit.
It runs on its own URL and shares the same Supabase database.
