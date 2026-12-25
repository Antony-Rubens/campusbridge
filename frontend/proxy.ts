import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl

  // API route handlers check the session and role themselves
  // (see `requireApiRole` in lib/supabase/server.ts).
  if (pathname.startsWith('/api/')) return supabaseResponse

  const publicRoutes = ['/', '/auth/callback']
  if (publicRoutes.includes(pathname)) return supabaseResponse

  if (!user) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_profile_complete')
    .eq('id', user.id)
    .single()

  if (pathname !== '/register-details') {
    if (!profile || !profile.is_profile_complete) {
      return NextResponse.redirect(new URL('/register-details', request.url))
    }
  }

  if (pathname.startsWith('/admin') && profile?.role !== 'system_admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }
  if (pathname.startsWith('/faculty') && profile?.role !== 'faculty' && profile?.role !== 'system_admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}