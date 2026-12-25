import { redirect } from 'next/navigation'
import { getSessionProfile } from '@/lib/supabase/server'

// Server-side guard for every /faculty page. Faculty and system admins only.
export default async function FacultyLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSessionProfile()

  if (!user) redirect('/')
  if (!profile || (profile.role !== 'faculty' && profile.role !== 'system_admin')) {
    redirect('/dashboard')
  }

  return <>{children}</>
}
