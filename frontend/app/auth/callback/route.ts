import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (code) {
    const supabase = await createServerSupabase()

    const { data: { session }, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && session) {
      const userId = session.user.id
      const userEmail = session.user.email

      // Try find profile by id first
      let { data: profile } = await supabase
        .from('profiles')
        .select('id, role, is_profile_complete')
        .eq('id', userId)
        .single()

      // Fall back to email match (pre-created profiles from CSV).
      // New auth users are linked to a pending profile by the database
      // trigger `handle_new_user`. This read covers older pending rows.
      if (!profile && userEmail) {
        const { data: byEmail } = await supabase
          .from('profiles')
          .select('id, role, is_profile_complete')
          .eq('email', userEmail)
          .single()

        if (byEmail) profile = byEmail
      }

      if (!profile) {
        // No profile — account not set up by admin yet
        return NextResponse.redirect(`${origin}/register-details`)
      }

      if (!profile.is_profile_complete) {
        return NextResponse.redirect(`${origin}/register-details`)
      }

      // Redirect based on actual role in DB — ignore landing page selection
      // The landing page role selector is only UX guidance, not access control
      if (profile.role === 'system_admin') return NextResponse.redirect(`${origin}/admin`)
      if (profile.role === 'faculty') return NextResponse.redirect(`${origin}/faculty`)
      return NextResponse.redirect(`${origin}/dashboard`)
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth_failed`)
}
