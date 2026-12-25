'use client'

import { useCallback, useEffect, useState, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import Sidebar from '@/components/Sidebar'

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([])
  const [batches, setBatches] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [csvStatus, setCsvStatus] = useState('')
  const [csvError, setCsvError] = useState('')
  const [actionError, setActionError] = useState('')
  const [savingRoleId, setSavingRoleId] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const [{ data: u }, { data: b }, { data: d }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, role, roll_number, semester, scheme, department_id, batch_id, departments(name), batches!profiles_batch_id_fkey(name)').order('full_name').limit(500),
      supabase.from('batches').select('id, name, department_id, scheme, semester').order('name'),
      supabase.from('departments').select('id, name, code').order('name'),
    ])
    setUsers(u || [])
    setBatches(b || [])
    setDepartments(d || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = users.filter(u => {
    const matchSearch = !search ||
      u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      u.roll_number?.toLowerCase().includes(search.toLowerCase())
    const matchRole = !roleFilter || u.role === roleFilter
    return matchSearch && matchRole
  })

  const handleRoleChange = async (userId: string, newRole: string) => {
    setActionError(''); setSavingRoleId(userId)
    try {
      const res = await fetch('/api/admin/users/role', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: newRole }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update the role.')
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u))
    } catch (e: any) {
      setActionError(e.message || 'Could not update the role.')
    } finally {
      setSavingRoleId('')
    }
  }

  const downloadTemplate = () => {
    const csv = 'full_name,email,roll_number,department_code,semester,academic_year,scheme,role\nAntony Rubens,antony@aisat.ac.in,AIK23CS032,CSE,5,2023-27,2019,student\nDr. John Faculty,john@aisat.ac.in,,CSE,,,2019,faculty'
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'campusbridge_users_template.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true); setCsvStatus(''); setCsvError('')

    try {
      if (file.size > 1_000_000) throw new Error('CSV file is too large.')
      const text = await file.text()

      const res = await fetch('/api/admin/users/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Upload failed.')

      const failed = data.failed || 0
      setCsvStatus(`✓ ${data.created || 0} created, ${data.updated || 0} updated.${failed > 0 ? ` ${failed} failed.` : ''}`)
      const errs: string[] = Array.isArray(data.errors) ? data.errors : []
      if (errs.length) {
        const more = (data.errorCount || errs.length) - errs.length
        setCsvError(errs.join('\n') + (more > 0 ? `\n...and ${more} more` : ''))
      }
      await load()
    } catch (err: any) {
      setCsvError(err.message || 'Upload failed.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="page-wrapper">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">{users.length} total users on the platform</p>
        </div>

        <div className="card" style={{ marginBottom: '24px', borderColor: '#4f8ef720' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-3)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>
            Bulk Upload Users via CSV
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-ghost btn-sm" onClick={downloadTemplate}>↓ Download Template</button>
            <div style={{ position: 'relative', display: 'inline-flex' }}>
              <button className="btn btn-primary btn-sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? 'Uploading...' : '↑ Upload CSV'}
              </button>
              <input ref={fileRef} type="file" accept=".csv" onChange={handleCSVUpload} style={{ display: 'none', position: 'absolute' }} disabled={uploading} />
            </div>
            {csvStatus && <span style={{ fontSize: '12px', color: 'var(--green)' }}>{csvStatus}</span>}
          </div>
          {csvError && (
            <div style={{ marginTop: '10px', background: 'var(--red-glow)', borderRadius: 'var(--radius-sm)', padding: '10px', fontSize: '11px', color: 'var(--red)', whiteSpace: 'pre-line' }}>
              {csvError}
            </div>
          )}
          <p style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '10px' }}>
            CSV columns: full_name, email, roll_number, department_code, semester, academic_year, scheme, role
          </p>
          <p style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>
            New emails get a pending profile. The person can sign in with Google after that.
          </p>
        </div>

        {actionError && (
          <div style={{ background: 'var(--red-glow)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', fontSize: '12px', color: 'var(--red)', marginBottom: '16px' }}>
            {actionError}
          </div>
        )}

        <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <input className="input" placeholder="Search name, email or roll number..." value={search} onChange={e => setSearch(e.target.value)} style={{ maxWidth: '280px' }} />
          <select className="input" value={roleFilter} onChange={e => setRoleFilter(e.target.value)} style={{ maxWidth: '150px' }}>
            <option value="">All Roles</option>
            <option value="student">Student</option>
            <option value="faculty">Faculty</option>
            <option value="system_admin">Admin</option>
          </select>
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ height: '60px', borderRadius: 'var(--radius)' }} />)}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px 120px 120px 100px', gap: '12px', padding: '8px 16px', fontSize: '11px', color: 'var(--text-3)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <span>User</span><span>Department</span><span>Roll No.</span><span>Batch</span><span>Role</span>
            </div>
            {filtered.map(u => (
              <div key={u.id} className="card" style={{ display: 'grid', gridTemplateColumns: '1fr 180px 120px 120px 100px', gap: '12px', alignItems: 'center', padding: '12px 16px' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '600' }}>{u.full_name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>{u.email}</div>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>{u.departments?.name || '—'}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-2)', fontFamily: 'monospace' }}>{u.roll_number || '—'}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>{u.batches?.name || '—'}</div>
                <select className="input" value={u.role} onChange={e => handleRoleChange(u.id, e.target.value)} disabled={savingRoleId === u.id} style={{ fontSize: '11px', padding: '4px 8px' }}>                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="system_admin">Admin</option>
                </select>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="empty-state"><div className="empty-title">No users found</div></div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}