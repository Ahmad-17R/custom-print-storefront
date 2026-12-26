import { useState } from 'react'
import { AdminLayout, Badge, Btn, SearchInput, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Row, Select, SmallBtn, Tabs, TextArea, TextInput, useLoad } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { api } from '../../lib/api'
import { day, dayTime } from '../lib/styles'

type Stage = 'applied' | 'screening' | 'interview' | 'offer' | 'hired' | 'rejected'
interface Applicant { id: string; name: string; email: string; phone: string | null; position: string; status: Stage; source: string | null; notes: string | null; interviewAt: string | null; departmentId: string | null; department: { name: string } | null; employeeId: string | null; appliedAt: string }
type Form = { id?: string; name: string; email: string; phone: string; position: string; departmentId: string; source: string; notes: string; interviewAt: string; status: Stage }
interface Named { id: string; name: string }

const LABEL: Record<Stage, [string, string]> = { applied: ['Applied', '#64748B'], screening: ['Screening', '#8B5CF6'], interview: ['Interview', '#F59E0B'], offer: ['Offer', '#1D4ED8'], hired: ['Hired', '#10B981'], rejected: ['Rejected', '#EF4444'] }
const STAGES = Object.keys(LABEL) as Stage[]
const localField = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export function ApplicantsPage() {
  const { can } = useAuth()
  const [q, setQ] = useState('')
  const [stage, setStage] = useState<Stage | 'all'>('all')
  const list = useLoad(() => api.get<{ data: Applicant[]; counts: Partial<Record<Stage, number>> }>(`/applicants?pageSize=200&q=${encodeURIComponent(q)}${stage === 'all' ? '' : `&status=${stage}`}`), `${q}|${stage}`)
  const lists = useLoad(() => Promise.all(['/departments?pageSize=200', '/warehouses?pageSize=200'].map(u => api.get<{ data: Named[] }>(u).then(r => r.data))), 'lists')
  const [departments, warehouses] = lists.data ?? [[], []]
  const [form, setForm] = useState<Form | null>(null)
  const [hire, setHire] = useState<{ a: Applicant; joinDate: string; salary: string; warehouseId: string } | null>(null)
  const [done, setDone] = useState('')
  const set = (patch: Partial<Form>) => setForm(f => f && { ...f, ...patch })
  const rows = list.data?.data ?? []

  const save = async () => {
    const { id, status, interviewAt, ...rest } = form!
    const body = { ...rest, interviewAt: interviewAt ? new Date(interviewAt).toISOString() : null, ...(status !== 'hired' ? { status } : {}) }
    if (id) await api.patch(`/applicants/${id}`, body); else await api.post('/applicants', body)
    setForm(null); list.reload()
  }
  const doHire = async () => {
    const { a, ...body } = hire!
    const r = await api.post<{ employeeNo: string }>(`/applicants/${a.id}/hire`, body)
    setHire(null); setDone(`${a.name} is now employee ${r.employeeNo}. Give them a login and rights under Employees.`); list.reload()
  }

  return (
    <AdminLayout title="Applicants" actions={<><SearchInput value={q} onChange={setQ} placeholder="Name, email or position…" /><Btn label="+ Add Applicant" onClick={() => setForm({ name: '', email: '', phone: '', position: '', departmentId: '', source: '', notes: '', interviewAt: '', status: 'applied' })} /></>}>
      {done && <Notice tone="ok">{done}</Notice>}
      <Tabs<Stage | 'all'> value={stage} onChange={setStage} options={[{ value: 'all', label: 'All' }, ...STAGES.map(s => ({ value: s, label: `${LABEL[s][0]} (${list.data?.counts[s] ?? 0})` }))]} />
      <ListState loading={list.loading} error={list.error || lists.error} reload={() => { list.reload(); lists.reload() }} empty={!rows.length && 'No applicants here.'}>
        <Table columns={[{ key: 'name', label: 'Name' }, { key: 'position', label: 'Position', width: 190 }, { key: 'stage', label: 'Stage', width: 150 }, { key: 'applied', label: 'Applied', width: 120 }, { key: 'actions', label: '', width: 210 }]}
          rows={rows.map(a => ({
            name: <><strong style={{ fontWeight: 600 }}>{a.name}</strong><div style={{ fontSize: 12, color: '#64748B' }}>{a.email}{a.phone ? ` · ${a.phone}` : ''}</div></>, position: <>{a.position}<div style={{ fontSize: 12, color: '#64748B' }}>{a.department?.name}</div></>,
            stage: <><Badge label={LABEL[a.status][0]} color={LABEL[a.status][1]} />{a.status === 'interview' && a.interviewAt && <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>{dayTime(a.interviewAt)}</div>}</>, applied: day(a.appliedAt),
            actions: <Actions>
              <SmallBtn label="Open" onClick={() => setForm({ id: a.id, name: a.name, email: a.email, phone: a.phone ?? '', position: a.position, departmentId: a.departmentId ?? '', source: a.source ?? '', notes: a.notes ?? '', interviewAt: localField(a.interviewAt), status: a.status })} />
              {!a.employeeId && a.status !== 'rejected' && can('employees') && <SmallBtn label="Hire" onClick={() => setHire({ a, joinDate: new Date().toISOString().slice(0, 10), salary: '', warehouseId: '' })} />}
              {!a.employeeId && <SmallBtn label="Delete" danger onClick={async () => { if (window.confirm(`Delete ${a.name}'s application?`)) { await api.delete(`/applicants/${a.id}`); list.reload() } }} />}
            </Actions>,
          }))} />
      </ListState>
      {form && <FormModal title={form.id ? form.name : 'Add applicant'} width={600} onClose={() => setForm(null)} onSave={save}>
        <Row><Field label="Name"><TextInput required autoFocus value={form.name} onChange={e => set({ name: e.target.value })} /></Field><Field label="Position"><TextInput required value={form.position} onChange={e => set({ position: e.target.value })} /></Field></Row>
        <Row><Field label="Email"><TextInput required type="email" value={form.email} onChange={e => set({ email: e.target.value })} /></Field><Field label="Phone"><TextInput type="tel" value={form.phone} onChange={e => set({ phone: e.target.value })} /></Field></Row>
        <Row>
          <Field label="Department"><Select value={form.departmentId} onChange={e => set({ departmentId: e.target.value })} options={[{ value: '', label: 'Not set' }, ...departments.map(d => ({ value: d.id, label: d.name }))]} /></Field>
          <Field label="Where they found us"><TextInput value={form.source} onChange={e => set({ source: e.target.value })} placeholder="LinkedIn, referral…" /></Field>
        </Row>
        {form.status !== 'hired' && <Row>
          <Field label="Stage"><Select value={form.status} onChange={e => set({ status: e.target.value as Stage })} options={STAGES.filter(s => s !== 'hired').map(s => ({ value: s, label: LABEL[s][0] }))} /></Field>
          <Field label="Interview"><TextInput type="datetime-local" value={form.interviewAt} onChange={e => set({ interviewAt: e.target.value })} /></Field>
        </Row>}
        <Field label="Notes"><TextArea value={form.notes} onChange={e => set({ notes: e.target.value })} /></Field>
      </FormModal>}
      {hire && <FormModal title={`Hire ${hire.a.name}`} saveLabel="Hire" onClose={() => setHire(null)} onSave={doHire}>
        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>This makes an employee record for {hire.a.position}. A login is given separately, under Employees.</p>
        <Row><Field label="Start date"><TextInput type="date" required value={hire.joinDate} onChange={e => setHire({ ...hire, joinDate: e.target.value })} /></Field><Field label="Monthly salary (AED)"><TextInput type="number" min={0} step="0.01" value={hire.salary} onChange={e => setHire({ ...hire, salary: e.target.value })} /></Field></Row>
        <Field label="Works at"><Select value={hire.warehouseId} onChange={e => setHire({ ...hire, warehouseId: e.target.value })} options={[{ value: '', label: 'Not set' }, ...warehouses.map(w => ({ value: w.id, label: w.name }))]} /></Field>
      </FormModal>}
    </AdminLayout>
  )
}
