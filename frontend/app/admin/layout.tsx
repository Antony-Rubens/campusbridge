import { redirect } from 'next/navigation'
import { getSessionProfile } from '@/lib/supabase/server'

// Server-side guard for every /admin page. The role comes from the database.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSessionProfile()

  if (!user) redirect('/')
  if (!profile || profile.role !== 'system_admin') redirect('/dashboard')

  return <>{children}</>
}
