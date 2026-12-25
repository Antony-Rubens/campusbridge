import { createServerClient } from '@supabase/ssr'
import type { User } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import type { Role } from '@/lib/supabase'

// Server-side Supabase client. It uses the signed-in user's cookies, so
// Row Level Security checks still apply. Never use the service role key here.
export async function createServerSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Server Components cannot set cookies. `proxy.ts` refreshes the
            // session cookies on each request instead.
          }
        },
      },
    }
  )
}

export interface SessionProfile {
  id: string
  email: string
  role: Role
  is_profile_complete: boolean
}

// Reads the signed-in user and their profile role from the database.
// The role always comes from `profiles.role`, never from the client.
export async function getSessionProfile() {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { supabase, user: null as User | null, profile: null as SessionProfile | null }
  }

  const { data } = await supabase
    .from('profiles')
    .select('id, email, role, is_profile_complete')
    .eq('id', user.id)
    .maybeSingle()

  return { supabase, user: user as User, profile: (data as SessionProfile | null) }
}

type ApiAuthResult =
  | {
      ok: true
      supabase: Awaited<ReturnType<typeof createServerSupabase>>
      user: User
      profile: SessionProfile
    }
  | { ok: false; status: 401 | 403; error: string }

// Use this at the top of every privileged route handler.
// It returns 401 when there is no session, 403 when the role is wrong.
export async function requireApiRole(roles: Role[]): Promise<ApiAuthResult> {
  const { supabase, user, profile } = await getSessionProfile()

  if (!user) {
    return { ok: false, status: 401, error: 'You must sign in first.' }
  }
  if (!profile) {
    return { ok: false, status: 403, error: 'Your profile is not set up.' }
  }
  if (!roles.includes(profile.role)) {
    return { ok: false, status: 403, error: 'You do not have access to this action.' }
  }

  return { ok: true, supabase, user, profile }
}
