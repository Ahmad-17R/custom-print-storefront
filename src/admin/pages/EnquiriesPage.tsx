import { useState } from 'react'
import { AdminLayout, Badge, Table } from '../components/AdminLayout'
import { Field, FormModal, ListState, Notice, Row, Select, Tabs, TextArea, TextInput, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { dayTime } from '../lib/styles'

interface Enquiry { id: string; kind: 'contact' | 'consultation'; name: string; email: string; phone: string | null; company: string | null; topic: string | null; message: string; preferredAt: string | null; scheduledAt: string | null; status: string; internalNote: string | null; handledBy: string | null; createdAt: string }
const STATUS: Record<string, [string, string]> = { new: ['New', '#1D4ED8'], scheduled: ['Scheduled', '#8B5CF6'], replied: ['Replied', '#10B981'], closed: ['Closed', '#64748B'] }
type Filter = 'new' | 'consultation' | 'contact' | 'all'

// The date field works in the UAE's time zone (always UTC+4), wherever the browser is
const toField = (iso: string | null) => iso ? new Date(new Date(iso).getTime() + 4 * 3600_000).toISOString().slice(0, 16) : ''
const uae = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

export function EnquiriesPage() {
  const [filter, setFilter] = useState<Filter>('new')
  const query = filter === 'new' ? '&status=new' : filter === 'all' ? '' : `&kind=${filter}`
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Enquiry[]; new: number }>(`/enquiries?pageSize=100${query}`), filter)
  const [open, setOpen] = useState<(Enquiry & { at: string }) | null>(null)
  const rows = data?.data ?? []

  const save = async () => {
    const e = open!, before = rows.find(r => r.id === e.id)!
    const moved = e.at && e.at !== toField(before.scheduledAt)
    await api.patch(`/enquiries/${e.id}`, { internalNote: e.internalNote ?? '', ...(e.status !== before.status ? { status: e.status } : {}), ...(moved ? { scheduledAt: `${e.at}:00+04:00` } : {}) })
    setOpen(null); reload()
  }

  return (
    <AdminLayout title="Enquiries & Consultations">
      <Tabs<Filter> value={filter} onChange={setFilter} options={[{ value: 'new', label: `New${data?.new ? ` (${data.new})` : ''}` }, { value: 'consultation', label: 'Consultations' }, { value: 'contact', label: 'Messages' }, { value: 'all', label: 'All' }]} />
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'Nothing here. Messages from the shop\'s contact page and consultation bookings appear in this list.'}>
        <Table columns={[{ key: 'at', label: 'Received', width: 150 }, { key: 'who', label: 'From', width: 220 }, { key: 'what', label: 'Message' }, { key: 'time', label: 'Consultation', width: 170 }, { key: 'status', label: 'Status', width: 110 }]}
          onRowClick={r => { const e = rows.find(x => x.id === r.id)!; setOpen({ ...e, at: toField(e.scheduledAt ?? e.preferredAt) }) }}
          rows={rows.map(e => ({
            id: e.id, at: dayTime(e.createdAt), who: <><strong style={{ fontWeight: 600 }}>{e.name}</strong><div style={{ fontSize: 12, color: '#64748B' }}>{e.company ?? e.email}</div></>,
            what: <>{e.topic && <strong style={{ fontWeight: 600 }}>{e.topic}: </strong>}{e.message.length > 110 ? `${e.message.slice(0, 110)}…` : e.message}</>, time: e.kind === 'consultation' ? uae(e.scheduledAt ?? e.preferredAt) : '', status: <Badge label={STATUS[e.status]?.[0] ?? e.status} color={STATUS[e.status]?.[1] ?? '#64748B'} />,
          }))} />
      </ListState>
      {open && <FormModal title={open.kind === 'consultation' ? `Consultation: ${open.name}` : `Message from ${open.name}`} width={620} onClose={() => setOpen(null)} onSave={save}>
        <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>
          <a href={`mailto:${open.email}`}>{open.email}</a>{open.phone && <> · <a href={`tel:${open.phone.replace(/[^\d+]/g, '')}`}>{open.phone}</a></>}{open.company && <> · {open.company}</>}
          <p style={{ whiteSpace: 'pre-wrap', background: '#F8FAFC', borderRadius: 8, padding: 14, margin: '10px 0 0', wordBreak: 'break-word' }}>{open.topic && <strong>{open.topic}<br /></strong>}{open.message}</p>
        </div>
        {open.kind === 'consultation' && <>
          <Notice tone="info">Asked for {uae(open.preferredAt)} (UAE time). The customer gets an email when you set or change the time.</Notice>
          <Field label="Consultation time (UAE)"><TextInput type="datetime-local" value={open.at} onChange={e => setOpen({ ...open, at: e.target.value, status: 'scheduled' })} /></Field>
        </>}
        <Row><Field label="Status"><Select value={open.status} onChange={e => setOpen({ ...open, status: e.target.value })} options={Object.entries(STATUS).filter(([k]) => k !== 'scheduled' || open.kind === 'consultation').map(([value, [label]]) => ({ value, label }))} /></Field></Row>
        <Field label="Note for your team" hint={open.handledBy ? `Last changed by ${open.handledBy}` : undefined}><TextArea rows={3} value={open.internalNote ?? ''} onChange={e => setOpen({ ...open, internalNote: e.target.value })} /></Field>
      </FormModal>}
    </AdminLayout>
  )
}
