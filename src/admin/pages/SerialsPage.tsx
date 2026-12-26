import { useState } from 'react'
import { AdminLayout, Badge, Btn, SearchInput, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Select, SmallBtn, Tabs, TextArea, TextInput, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { day } from '../lib/styles'

type Status = 'available' | 'sold' | 'returned' | 'scrapped'
interface Serial { id: string; serial: string; status: Status; soldTo: string | null; note: string | null; createdAt: string; product: { id: string; name: string } }
const LABEL: Record<Status, [string, string]> = { available: ['Available', '#10B981'], sold: ['Sold', '#1D4ED8'], returned: ['Returned', '#F59E0B'], scrapped: ['Scrapped', '#64748B'] }
const ALL = Object.keys(LABEL) as Status[]

export function SerialsPage() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<Status | 'all'>('all')
  const list = useLoad(() => api.get<{ data: Serial[]; counts: Partial<Record<Status, number>> }>(`/serials?pageSize=200&q=${encodeURIComponent(q)}${status === 'all' ? '' : `&status=${status}`}`), `${q}|${status}`)
  const products = useLoad(() => api.get<{ data: { id: string; name: string }[] }>('/products?pageSize=500').then(r => r.data), 'products')
  const [add, setAdd] = useState<{ productId: string; serials: string; note: string } | null>(null)
  const [edit, setEdit] = useState<Serial | null>(null)
  const rows = list.data?.data ?? []

  return (
    <AdminLayout title="Serial Numbers" actions={<><SearchInput value={q} onChange={setQ} placeholder="Serial, order or customer…" /><Btn label="+ Add Serial Numbers" onClick={() => setAdd({ productId: '', serials: '', note: '' })} /></>}>
      <Tabs<Status | 'all'> value={status} onChange={setStatus} options={[{ value: 'all', label: 'All' }, ...ALL.map(s => ({ value: s, label: `${LABEL[s][0]} (${list.data?.counts[s] ?? 0})` }))]} />
      <ListState loading={list.loading} error={list.error || products.error} reload={() => { list.reload(); products.reload() }} empty={!rows.length && 'No serial numbers here. Use them for single items you may need to trace later: signs, displays, machines.'}>
        <Table columns={[{ key: 'serial', label: 'Serial number', width: 190 }, { key: 'product', label: 'Product' }, { key: 'status', label: 'Status', width: 110 }, { key: 'soldTo', label: 'Sold to' }, { key: 'added', label: 'Added', width: 120 }, { key: 'actions', label: '', width: 140 }]}
          rows={rows.map(s => ({
            serial: <code style={{ fontSize: 12.5 }}>{s.serial}</code>, product: <>{s.product.name}{s.note && <div style={{ fontSize: 12, color: '#64748B' }}>{s.note}</div>}</>, status: <Badge label={LABEL[s.status][0]} color={LABEL[s.status][1]} />, soldTo: s.soldTo ?? '—', added: day(s.createdAt),
            actions: <Actions><SmallBtn label="Edit" onClick={() => setEdit(s)} />{s.status === 'available' && <SmallBtn label="Delete" danger onClick={async () => { if (window.confirm(`Delete ${s.serial}?`)) { await api.delete(`/serials/${s.id}`); list.reload() } }} />}</Actions>,
          }))} />
      </ListState>
      {add && <FormModal title="Add serial numbers" onClose={() => setAdd(null)} onSave={async () => { await api.post('/serials', add); setAdd(null); list.reload() }}>
        <Field label="Product"><Select required value={add.productId} onChange={e => setAdd({ ...add, productId: e.target.value })} options={[{ value: '', label: 'Choose…' }, ...(products.data ?? []).map(p => ({ value: p.id, label: p.name }))]} /></Field>
        <Field label="Serial numbers" hint="One per line, up to 500"><TextArea required rows={7} value={add.serials} onChange={e => setAdd({ ...add, serials: e.target.value })} style={{ fontFamily: 'monospace' }} /></Field>
        <Field label="Note"><TextInput value={add.note} onChange={e => setAdd({ ...add, note: e.target.value })} /></Field>
      </FormModal>}
      {edit && <FormModal title={edit.serial} onClose={() => setEdit(null)} onSave={async () => { await api.patch(`/serials/${edit.id}`, { status: edit.status, soldTo: edit.soldTo ?? '', note: edit.note ?? '' }); setEdit(null); list.reload() }}>
        <Field label="Status"><Select value={edit.status} onChange={e => setEdit({ ...edit, status: e.target.value as Status })} options={ALL.map(s => ({ value: s, label: LABEL[s][0] }))} /></Field>
        {edit.status === 'available' ? edit.soldTo && <Notice tone="warn">"Sold to" is cleared when an item becomes available again.</Notice>
          : <Field label="Sold to" hint="Order number or customer"><TextInput required={edit.status === 'sold'} value={edit.soldTo ?? ''} onChange={e => setEdit({ ...edit, soldTo: e.target.value })} /></Field>}
        <Field label="Note"><TextInput value={edit.note ?? ''} onChange={e => setEdit({ ...edit, note: e.target.value })} /></Field>
      </FormModal>}
    </AdminLayout>
  )
}
