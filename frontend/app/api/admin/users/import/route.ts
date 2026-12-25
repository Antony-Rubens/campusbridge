import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/supabase/server'
import { cleanText, parseCsv, validateUserImportRow } from '@/lib/validation'

const MAX_CSV_CHARS = 1_000_000 // about 1 MB of text
const MAX_ROWS = 1000

// POST /api/admin/users/import
// Body: { csv: string } with headers:
//   full_name,email,roll_number,department_code,semester,academic_year,scheme,role
// Existing profiles (same email) are updated. New emails get a pending profile
// (random id, is_profile_complete = false). On first Google login the database
// trigger `handle_new_user` links the pending profile to the new auth user.
export async function POST(request: Request) {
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

  const csv = (body as { csv?: unknown } | null)?.csv
  if (typeof csv !== 'string' || !csv.trim()) {
    return NextResponse.json({ error: 'CSV text is required.' }, { status: 400 })
  }
  if (csv.length > MAX_CSV_CHARS) {
    return NextResponse.json({ error: 'CSV file is too large.' }, { status: 400 })
  }

  const records = parseCsv(csv)
  if (records.length < 2) {
    return NextResponse.json(
      { error: 'CSV needs a header row and at least one data row.' },
      { status: 400 }
    )
  }
  if (records.length - 1 > MAX_ROWS) {
    return NextResponse.json(
      { error: `CSV has too many rows. Max ${MAX_ROWS}.` },
      { status: 400 }
    )
  }

  const headers = records[0].map(h => cleanText(h, 40).toLowerCase())
  if (!headers.includes('email')) {
    return NextResponse.json({ error: 'CSV header must include email.' }, { status: 400 })
  }

  const [{ data: departments }, { data: batches }] = await Promise.all([
    auth.supabase.from('departments').select('id, code'),
    auth.supabase.from('batches').select('id, department_id, scheme, semester'),
  ])

  const deptList = departments || []
  const batchList = batches || []

  let created = 0
  let updated = 0
  let failed = 0
  const errors: string[] = []

  for (let i = 1; i < records.length; i++) {
    const rowNumber = i + 1 // header is line 1
    const result = validateUserImportRow(records[i], headers)
    if (!result.row) {
      failed++
      errors.push(`Row ${rowNumber}: ${result.error}`)
      continue
    }
    const row = result.row

    const dept = row.department_code
      ? deptList.find(d => cleanText(d.code, 10).toUpperCase() === row.department_code)
      : null
    if (row.department_code && !dept) {
      failed++
      errors.push(`Row ${rowNumber}: unknown department code "${row.department_code}"`)
      continue
    }

    const batch = row.role === 'student' && dept && row.semester
      ? batchList.find(b => b.department_id === dept.id && b.semester === row.semester)
      : null

    try {
      const { data: existing, error: findError } = await auth.supabase
        .from('profiles')
        .select('id')
        .eq('email', row.email)
        .maybeSingle()
      if (findError) throw findError

      const fields = {
        full_name: row.full_name,
        role: row.role,
        roll_number: row.roll_number,
        department_id: dept?.id || null,
        batch_id: batch?.id || null,
        semester: row.semester,
        scheme: row.scheme || batch?.scheme || '2024',
      }

      if (existing?.id) {
        const { error } = await auth.supabase
          .from('profiles')
          .update(fields)
          .eq('id', existing.id)
        if (error) throw error
        updated++
      } else {
        const { error } = await auth.supabase.from('profiles').insert({
          id: randomUUID(),
          email: row.email,
          ...fields,
          is_profile_complete: false,
          skills: [],
        })
        if (error) throw error
        created++
      }
    } catch (err) {
      failed++
      const message = err instanceof Error ? err.message : 'unknown error'
      errors.push(`Row ${rowNumber}: ${message}`)
    }
  }

  return NextResponse.json({
    created,
    updated,
    failed,
    errors: errors.slice(0, 20),
    errorCount: errors.length,
  })
}
