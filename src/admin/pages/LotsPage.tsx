import { useState } from 'react'
import { AdminLayout, Badge, Btn, SearchInput, StatCard, StatGrid, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Row, Select, SmallBtn, Tabs, TextInput, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { day } from '../lib/styles'

interface Named { id: string; name: string }
interface Lot { id: string; lotNumber: string; quantity: number; manufacturedAt: string | null; expiryDate: string | null; note: string | null; materialId: string; warehouseId: string; supplierId: string | null; material: Named & { unit: string }; warehouse: Named; supplier: Named | null }
type Form = { id?: string; lotNumber: string; materialId: string; warehouseId: string; supplierId: string; quantity: string; manufacturedAt: string; expiryDate: string; note: string }
type Expiry = 'all' | 'soon' | 'expired'

const [NOW, SOON] = [Date.now(), Date.now() + 30 * 86400000]
const state = (l: Lot): [string, string] => {
  if (!l.quantity) return ['Used up', '#64748B']
  const t = l.expiryDate ? new Date(l.expiryDate).getTime() : Infinity
  return t < NOW ? ['Expired', '#EF4444'] : t < SOON ? ['Expires soon', '#F59E0B'] : ['Good', '#10B981']
}
const blank = (names: Named[], text: string) => [{ value: '', label: text }, ...names.map(n => ({ value: n.id, label: n.name }))]

export function LotsPage() {
  const [q, setQ] = useState('')
  const [expiry, setExpiry] = useState<Expiry>('all')
  const lots = useLoad(() => api.get<{ data: Lot[]; expired: number; expiring: number; meta: { total: number } }>(`/lots?pageSize=200&q=${encodeURIComponent(q)}${expiry === 'all' ? '' : `&expiry=${expiry}`}`), `${q}|${expiry}`)
  const lists = useLoad(() => Promise.all(['/materials?pageSize=500', '/warehouses?pageSize=200', '/suppliers?pageSize=500'].map(u => api.get<{ data: Named[] }>(u).then(r => r.data))), 'lists')
  const [materials, warehouses, suppliers] = lists.data ?? [[], [], []]
  const [form, setForm] = useState<Form | null>(null)
  const set = (patch: Partial<Form>) => setForm(f => f && { ...f, ...patch })
  const rows = lots.data?.data ?? []

  const save = async () => {
    const { id, materialId, ...rest } = form!, body = { ...rest, quantity: Number(rest.quantity) }
    if (id) await api.patch(`/lots/${id}`, body); else await api.post('/lots', { ...body, materialId })
    setForm(null); lots.reload()
  }

  return (
    <AdminLayout title="Lots & Batches" actions={<><SearchInput value={q} onChange={setQ} placeholder="Lot number or material…" /><Btn label="+ Add Lot" onClick={() => setForm({ lotNumber: '', materialId: '', warehouseId: warehouses[0]?.id ?? '', supplierId: '', quantity: '', manufacturedAt: '', expiryDate: '', note: '' })} /></>}>
      <StatGrid>
        <StatCard label="Lots" value={String(lots.data?.meta.total ?? 0)} sub="In this list" />
        <StatCard label="Expired" value={String(lots.data?.expired ?? 0)} sub="Still on the shelf" color="#EF4444" />
        <StatCard label="Expiring" value={String(lots.data?.expiring ?? 0)} sub="Within 30 days" color="#F59E0B" />
      </StatGrid>
      <Tabs<Expiry> value={expiry} onChange={setExpiry} options={[{ value: 'all', label: 'All' }, { value: 'soon', label: 'Expiring soon' }, { value: 'expired', label: 'Expired' }]} />
      <ListState loading={lots.loading} error={lots.error || lists.error} reload={() => { lots.reload(); lists.reload() }} empty={!rows.length && 'No lots here. Use lots for inks, laminates and adhesives that expire.'}>
        <Table columns={[{ key: 'lot', label: 'Lot', width: 140 }, { key: 'material', label: 'Material' }, { key: 'qty', label: 'Left', width: 110 }, { key: 'warehouse', label: 'Warehouse', width: 150 }, { key: 'supplier', label: 'Supplier', width: 150 }, { key: 'expiry', label: 'Expires', width: 120 }, { key: 'state', label: '', width: 110 }, { key: 'actions', label: '', width: 130 }]}
          rows={rows.map(l => ({
            lot: <strong style={{ fontWeight: 600 }}>{l.lotNumber}</strong>, material: <>{l.material.name}{l.note && <div style={{ fontSize: 12, color: '#64748B' }}>{l.note}</div>}</>, qty: `${l.quantity} ${l.material.unit}`, warehouse: l.warehouse.name, supplier: l.supplier?.name ?? '—', expiry: day(l.expiryDate),
            state: <Badge label={state(l)[0]} color={state(l)[1]} />,
            actions: <Actions><SmallBtn label="Edit" onClick={() => setForm({ id: l.id, lotNumber: l.lotNumber, materialId: l.materialId, warehouseId: l.warehouseId, supplierId: l.supplierId ?? '', quantity: String(l.quantity), manufacturedAt: l.manufacturedAt?.slice(0, 10) ?? '', expiryDate: l.expiryDate?.slice(0, 10) ?? '', note: l.note ?? '' })} /><SmallBtn label="Delete" danger onClick={async () => { if (window.confirm(`Delete lot ${l.lotNumber}?`)) { await api.delete(`/lots/${l.id}`); lots.reload() } }} /></Actions>,
          }))} />
      </ListState>
      {form && <FormModal title={form.id ? 'Edit lot' : 'Add lot'} onClose={() => setForm(null)} onSave={save}>
        <Notice tone="info">A lot is a note about a delivery. It doesn't change your stock levels.</Notice>
        <Row>
          <Field label="Lot number"><TextInput required autoFocus value={form.lotNumber} onChange={e => set({ lotNumber: e.target.value })} /></Field>
          <Field label="Quantity left"><TextInput required type="number" min={0} step={1} value={form.quantity} onChange={e => set({ quantity: e.target.value })} /></Field>
        </Row>
        <Field label="Material"><Select required disabled={!!form.id} value={form.materialId} onChange={e => set({ materialId: e.target.value })} options={blank(materials, 'Choose…')} /></Field>
        <Row>
          <Field label="Warehouse"><Select required value={form.warehouseId} onChange={e => set({ warehouseId: e.target.value })} options={blank(warehouses, 'Choose…')} /></Field>
          <Field label="Supplier"><Select value={form.supplierId} onChange={e => set({ supplierId: e.target.value })} options={blank(suppliers, 'Not set')} /></Field>
        </Row>
        <Row>
          <Field label="Made on"><TextInput type="date" value={form.manufacturedAt} onChange={e => set({ manufacturedAt: e.target.value })} /></Field>
          <Field label="Expires on"><TextInput type="date" value={form.expiryDate} onChange={e => set({ expiryDate: e.target.value })} /></Field>
        </Row>
        <Field label="Note"><TextInput value={form.note} onChange={e => set({ note: e.target.value })} /></Field>
      </FormModal>}
    </AdminLayout>
  )
}
