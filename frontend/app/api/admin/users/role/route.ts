import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { isRole, isValidUuid } from '@/lib/validation'

// PATCH /api/admin/users/role
// Body: { userId: string, role: 'student' | 'faculty' | 'system_admin' }
// Only a system_admin can change a role.
export async function PATCH(request: Request) {
  const auth = await requireApiRole(['system_admin'])
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const { userId, role } = (body ?? {}) as { userId?: unknown; role?: unknown }

  if (!isValidUuid(userId)) {
    return NextResponse.json({ error: 'userId must be a valid user id.' }, { status: 400 })
  }
  if (!isRole(role)) {
    return NextResponse.json(
      { error: 'Role must be student, faculty or system_admin.' },
      { status: 400 }
    )
  }
  if (userId === auth.user.id) {
    return NextResponse.json({ error: 'You cannot change your own role.' }, { status: 400 })
  }

  const { error } = await auth.supabase
    .from('profiles')
    .update({ role })
    .eq('id', userId)

  if (error) {
    return NextResponse.json({ error: 'Could not update the role.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
