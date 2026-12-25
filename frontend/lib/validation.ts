import type { Role, Scheme } from '@/lib/supabase'

// Shared input checks. Used by client forms and by server route handlers.

export const ROLES = ['student', 'faculty', 'system_admin'] as const
export const SCHEMES = ['2019', '2024'] as const

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const GITHUB_RE = /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]{1,39}\/?$/
const LINKEDIN_RE = /^[A-Za-z0-9-]{3,100}$/
const PHONE_RE = /^\+?[0-9][0-9 -]{6,15}$/
const ROLL_RE = /^[A-Za-z0-9/-]{2,30}$/

// Trim, collapse spaces and cut to the max length.
export function cleanText(value: unknown, maxLength = 100): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && EMAIL_RE.test(value)
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

export function isScheme(value: unknown): value is Scheme {
  return typeof value === 'string' && (SCHEMES as readonly string[]).includes(value)
}

export function isGithubUrl(value: string): boolean {
  return GITHUB_RE.test(value)
}

export function isLinkedinUsername(value: string): boolean {
  return LINKEDIN_RE.test(value)
}

export function isPhoneNumber(value: string): boolean {
  return PHONE_RE.test(value)
}

// Simple CSV parser. Handles quoted fields, commas inside quotes, escaped
// quotes and both LF and CRLF line ends. Blank lines are skipped.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  const input = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter(cells => cells.some(cell => cell.trim() !== ''))
}

export interface UserImportRow {
  full_name: string
  email: string
  roll_number: string | null
  department_code: string | null
  semester: number | null
  academic_year: string | null
  scheme: Scheme | null
  role: Role
}

// Validates one CSV data row. `headers` are the lowercase column names.
export function validateUserImportRow(
  cells: string[],
  headers: string[]
): { row?: UserImportRow; error?: string } {
  const rec: Record<string, string> = {}
  headers.forEach((h, i) => {
    rec[h] = cleanText(cells[i] ?? '', 200)
  })

  const email = (rec.email || '').toLowerCase()
  if (!email) return { error: 'email is required' }
  if (!isValidEmail(email)) return { error: `${email}: invalid email address` }

  const full_name = cleanText(rec.full_name, 100)
  if (!full_name) return { error: `${email}: full_name is required` }

  const roleRaw = (rec.role || 'student').toLowerCase()
  if (!isRole(roleRaw)) {
    return { error: `${email}: role must be student, faculty or system_admin` }
  }

  let semester: number | null = null
  if (rec.semester) {
    const n = Number(rec.semester)
    if (!Number.isInteger(n) || n < 1 || n > 8) {
      return { error: `${email}: semester must be a whole number from 1 to 8` }
    }
    semester = n
  }

  let scheme: Scheme | null = null
  if (rec.scheme) {
    if (!isScheme(rec.scheme)) {
      return { error: `${email}: scheme must be 2019 or 2024` }
    }
    scheme = rec.scheme
  }

  const roll_number = cleanText(rec.roll_number, 30)
  if (roll_number && !ROLL_RE.test(roll_number)) {
    return { error: `${email}: roll_number has invalid characters` }
  }

  const department_code = cleanText(rec.department_code, 10).toUpperCase()
  const academic_year = cleanText(rec.academic_year, 20)

  return {
    row: {
      full_name,
      email,
      roll_number: roll_number || null,
      department_code: department_code || null,
      semester,
      academic_year: academic_year || null,
      scheme,
      role: roleRaw,
    },
  }
}
