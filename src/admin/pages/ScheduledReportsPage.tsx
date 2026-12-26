import { useState } from 'react'
import { AdminLayout, Badge, Btn, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Row, Select, SmallBtn, TextInput, useLoad } from '../components/ui'
import { api, errorText } from '../../lib/api'
import { dayTime } from '../lib/styles'

interface Report { id: string; name: string; reportType: string; cronExpression: string; emailTo: string[]; isActive: boolean; nextRunAt: string | null; lastRunAt: string | null; lastStatus: string | null }
interface Form { id?: string; name: string; reportType: string; every: 'day' | 'week' | 'month' | 'custom'; hour: string; weekday: string; monthday: string; cron: string; emailTo: string; isActive: boolean }

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hourLabel = (h: string) => `${h.padStart(2, '0')}:00`

// The schedule is stored as a cron line; the form offers the common ones in plain words
function readCron(cron: string): Pick<Form, 'every' | 'hour' | 'weekday' | 'monthday' | 'cron'> {
  const base = { hour: '8', weekday: '1', monthday: '1', cron }
  const m = /^0 (\d{1,2}) (\*|\d{1,2}) \* (\*|\d)$/.exec(cron.trim())
  if (!m || (m[2] !== '*' && m[3] !== '*')) return { ...base, every: 'custom' }
  if (m[3] !== '*') return { ...base, hour: m[1], weekday: m[3], every: 'week' }
  if (m[2] !== '*') return { ...base, hour: m[1], monthday: m[2], every: 'month' }
  return { ...base, hour: m[1], every: 'day' }
}
const toCron = (f: Form) => f.every === 'custom' ? f.cron : `0 ${f.hour} ${f.every === 'month' ? f.monthday : '*'} * ${f.every === 'week' ? f.weekday : '*'}`
function words(cron: string) {
  const c = readCron(cron)
  return c.every === 'custom' ? cron : `${c.every === 'day' ? 'Every day' : c.every === 'week' ? `Every ${DAYS[Number(c.weekday)]}` : `Day ${c.monthday} of each month`} at ${hourLabel(c.hour)}`
}

export function ScheduledReportsPage() {
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.get<{ data: Report[] }>('/scheduled-reports').then(r => r.data), api.get<{ key: string; label: string }[]>('/scheduled-reports/types')]), 'reports')
  const [form, setForm] = useState<Form | null>(null)
  const [remove, setRemove] = useState<Report | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [reports, types] = data ?? [[], []]
  const label = (k: string) => types.find(t => t.key === k)?.label ?? k
  const set = (patch: Partial<Form>) => setForm(f => f && { ...f, ...patch })

  const save = async () => {
    const f = form!, body = { name: f.name, reportType: f.reportType, cronExpression: toCron(f), emailTo: f.emailTo, isActive: f.isActive }
    if (f.id) await api.patch(`/scheduled-reports/${f.id}`, body); else await api.post('/scheduled-reports', body)
    setForm(null); reload()
  }
  const run = async (r: Report) => {
    setNote(null)
    try { const x = await api.post<{ lastStatus: string }>(`/scheduled-reports/${r.id}/run`, {}); setNote({ ok: !/not set up|fail/i.test(x.lastStatus), text: `${r.name}: ${x.lastStatus}` }) }
    catch (e) { setNote({ ok: false, text: errorText(e) }) }
    reload()
  }

  return (
    <AdminLayout title="Scheduled Reports" actions={<Btn label="+ New Report" onClick={() => setForm({ name: '', reportType: types[0]?.key ?? 'sales', every: 'week', hour: '8', weekday: '1', monthday: '1', cron: '', emailTo: '', isActive: true })} />}>
      <Notice tone="info">Reports are emailed as an Excel-ready file. Times are UAE time.</Notice>
      {note && <Notice tone={note.ok ? 'ok' : 'warn'}>{note.text}</Notice>}
      <ListState loading={loading} error={error} reload={reload} empty={!reports.length && 'No scheduled reports yet.'}>
        <Table columns={[{ key: 'name', label: 'Report' }, { key: 'when', label: 'When', width: 210 }, { key: 'to', label: 'To' }, { key: 'next', label: 'Next', width: 150 }, { key: 'last', label: 'Last run', width: 200 }, { key: 'actions', label: '', width: 190 }]}
          rows={reports.map(r => ({
            name: <><strong style={{ fontWeight: 600 }}>{r.name}</strong><div style={{ fontSize: 12, color: '#64748B' }}>{label(r.reportType)}</div></>, when: words(r.cronExpression), to: r.emailTo.join(', '),
            next: r.isActive ? dayTime(r.nextRunAt) : <Badge label="Off" color="#64748B" />, last: r.lastRunAt ? <>{dayTime(r.lastRunAt)}<div style={{ fontSize: 12, color: '#64748B' }}>{r.lastStatus}</div></> : '—',
            actions: <Actions><SmallBtn label="Send now" onClick={() => run(r)} /><SmallBtn label="Edit" onClick={() => setForm({ id: r.id, name: r.name, reportType: r.reportType, emailTo: r.emailTo.join(', '), isActive: r.isActive, ...readCron(r.cronExpression) })} /><SmallBtn label="Delete" danger onClick={() => setRemove(r)} /></Actions>,
          }))} />
      </ListState>

      {form && <FormModal title={form.id ? 'Edit report' : 'New scheduled report'} onClose={() => setForm(null)} onSave={save}>
        <Field label="Name"><TextInput required autoFocus value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Weekly sales" /></Field>
        <Field label="Report"><Select value={form.reportType} onChange={e => set({ reportType: e.target.value })} options={types.map(t => ({ value: t.key, label: t.label }))} /></Field>
        <Row>
          <Field label="How often"><Select value={form.every} onChange={e => set({ every: e.target.value as Form['every'] })} options={[{ value: 'day', label: 'Every day' }, { value: 'week', label: 'Every week' }, { value: 'month', label: 'Every month' }, ...(form.every === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])]} /></Field>
          {form.every === 'week' && <Field label="Day"><Select value={form.weekday} onChange={e => set({ weekday: e.target.value })} options={DAYS.map((d, i) => ({ value: String(i), label: d }))} /></Field>}
          {form.every === 'month' && <Field label="Day of the month"><Select value={form.monthday} onChange={e => set({ monthday: e.target.value })} options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} /></Field>}
          {form.every === 'custom' ? <Field label="Schedule (cron)"><TextInput value={form.cron} onChange={e => set({ cron: e.target.value })} /></Field>
            : <Field label="Time"><Select value={form.hour} onChange={e => set({ hour: e.target.value })} options={Array.from({ length: 24 }, (_, i) => ({ value: String(i), label: hourLabel(String(i)) }))} /></Field>}
        </Row>
        <Field label="Send to" hint="Separate several addresses with commas"><TextInput required value={form.emailTo} onChange={e => set({ emailTo: e.target.value })} placeholder="owner@example.com" /></Field>
        <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={form.isActive} onChange={e => set({ isActive: e.target.checked })} /> Switched on</label>
      </FormModal>}
      {remove && <FormModal title="Delete this report?" danger saveLabel="Delete" onClose={() => setRemove(null)} onSave={async () => { await api.delete(`/scheduled-reports/${remove.id}`); setRemove(null); reload() }}>
        <p style={{ margin: 0, fontSize: 13.5 }}>"{remove.name}" will no longer be sent.</p>
      </FormModal>}
    </AdminLayout>
  )
}
