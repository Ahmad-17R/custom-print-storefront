import { useState } from 'react'
import { AdminLayout, Badge, Btn, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Select, SmallBtn, Tabs, TextInput, useLoad } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { aed, dayTime } from '../lib/styles'
import { api, errorText } from '../../lib/api'

interface Named { id: string; name: string }
interface Register extends Named { isActive: boolean; warehouse: Named; _count: { sessions: number } }
interface Sale { id: string; orderNumber: string; customerName: string | null; paymentMethod: string; total: string; status: 'completed' | 'refunded' | 'voided'; createdAt: string; session: { register: Named }; items: { id: string }[] }
interface Session { id: string; status: string; openedBy: string; closedBy: string | null; openedAt: string; closedAt: string | null; openingCash: string; closingCash: string | null; register: Named; _count: { orders: number } }
type Tab = 'registers' | 'sales' | 'sessions'

export function PosRegistersPage() {
  const [tab, setTab] = useState<Tab>('registers')
  const [add, setAdd] = useState(false)
  return (
    <AdminLayout title="POS Registers" actions={tab === 'registers' ? <Btn label="+ New Register" onClick={() => setAdd(true)} /> : undefined}>
      <Tabs<Tab> value={tab} onChange={setTab} options={[{ value: 'registers', label: 'Registers' }, { value: 'sales', label: 'Sales' }, { value: 'sessions', label: 'Drawer sessions' }]} />
      {tab === 'registers' ? <Registers add={add} onAdded={() => setAdd(false)} /> : tab === 'sales' ? <Sales /> : <Sessions />}
    </AdminLayout>
  )
}

function Registers({ add, onAdded }: { add: boolean; onAdded: () => void }) {
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.get<{ data: Register[] }>('/pos/registers?pageSize=200').then(r => r.data), api.get<{ data: Named[] }>('/warehouses?pageSize=200').then(r => r.data)]), 'registers')
  const [registers, warehouses] = data ?? [[], []]
  const [edit, setEdit] = useState<Register | null>(null)
  const [name, setName] = useState('')
  const [warehouseId, setWarehouse] = useState('')
  const [err, setErr] = useState('')
  const close = () => { setEdit(null); setName(''); setWarehouse(''); onAdded() }
  const save = async () => {
    if (edit) await api.patch(`/pos/registers/${edit.id}`, { name }); else await api.post('/pos/registers', { name, warehouseId })
    close(); reload()
  }
  const toggle = async (r: Register) => { setErr(''); try { await api.patch(`/pos/registers/${r.id}`, { isActive: !r.isActive }); reload() } catch (e) { setErr(errorText(e)) } }
  return <>
    {err && <Notice>{err}</Notice>}
    <ListState loading={loading} error={error} reload={reload} empty={!registers.length && 'No registers yet. Add one for each counter, then give it to an operator under Employees.'}>
      <Table columns={[{ key: 'name', label: 'Register' }, { key: 'warehouse', label: 'Warehouse' }, { key: 'sessions', label: 'Sessions', width: 90 }, { key: 'status', label: 'Status', width: 100 }, { key: 'actions', label: '', width: 170 }]}
        rows={registers.map(r => ({
          name: <strong style={{ fontWeight: 600 }}>{r.name}</strong>, warehouse: r.warehouse.name, sessions: r._count.sessions, status: <Badge label={r.isActive ? 'Active' : 'Off'} color={r.isActive ? '#10B981' : '#64748B'} />,
          actions: <Actions><SmallBtn label="Rename" onClick={() => { setName(r.name); setEdit(r) }} /><SmallBtn label={r.isActive ? 'Switch off' : 'Switch on'} danger={r.isActive} onClick={() => toggle(r)} /></Actions>,
        }))} />
    </ListState>
    {(add || edit) && <FormModal title={edit ? 'Rename register' : 'New register'} onClose={close} onSave={save}>
      <Field label="Name"><TextInput required autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Counter 1" /></Field>
      {!edit && <Field label="Warehouse"><Select required value={warehouseId} onChange={e => setWarehouse(e.target.value)} options={[{ value: '', label: 'Choose…' }, ...warehouses.map(w => ({ value: w.id, label: w.name }))]} /></Field>}
    </FormModal>}
  </>
}

function Sales() {
  const { can } = useAuth()
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Sale[] }>('/pos/orders?pageSize=200').then(r => r.data), 'sales')
  const [undo, setUndo] = useState<{ sale: Sale; kind: 'void' | 'refund' } | null>(null)
  const color = { completed: '#10B981', refunded: '#F59E0B', voided: '#EF4444' }
  return <>
    <ListState loading={loading} error={error} reload={reload} empty={!data?.length && 'No sales yet.'}>
      <Table columns={[{ key: 'number', label: 'Sale', width: 150 }, { key: 'at', label: 'Time', width: 150 }, { key: 'register', label: 'Register' }, { key: 'customer', label: 'Customer' }, { key: 'method', label: 'Paid by', width: 110 }, { key: 'total', label: 'Total', width: 120 }, { key: 'status', label: 'Status', width: 110 }, { key: 'actions', label: '', width: 140 }]}
        rows={(data ?? []).map(s => ({
          number: s.orderNumber, at: dayTime(s.createdAt), register: s.session.register.name, customer: s.customerName ?? '—', method: s.paymentMethod.replaceAll('_', ' '), total: <strong>{aed(s.total)}</strong>, status: <Badge label={s.status} color={color[s.status]} />,
          actions: s.status === 'completed' && can('feature.refunds') ? <Actions><SmallBtn label="Refund" danger onClick={() => setUndo({ sale: s, kind: 'refund' })} /><SmallBtn label="Void" danger onClick={() => setUndo({ sale: s, kind: 'void' })} /></Actions> : '',
        }))} />
    </ListState>
    {undo && <FormModal title={`${undo.kind === 'void' ? 'Void' : 'Refund'} ${undo.sale.orderNumber}?`} danger saveLabel={undo.kind === 'void' ? 'Void sale' : 'Refund sale'} onClose={() => setUndo(null)} onSave={async () => { await api.post(`/pos/orders/${undo.sale.id}/${undo.kind}`, {}); setUndo(null); reload() }}>
      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>{undo.kind === 'void' ? 'Use this when the sale was entered by mistake.' : `Give ${aed(undo.sale.total)} back to the customer.`} The sale stays in the list and its amounts are taken back out of the books. This can't be undone.</p>
    </FormModal>}
  </>
}

function Sessions() {
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Session[] }>('/pos/sessions?pageSize=200').then(r => r.data), 'sessions')
  return (
    <ListState loading={loading} error={error} reload={reload} empty={!data?.length && 'No sessions yet.'}>
      <Table columns={[{ key: 'register', label: 'Register' }, { key: 'opened', label: 'Opened', width: 210 }, { key: 'closed', label: 'Closed', width: 210 }, { key: 'sales', label: 'Sales', width: 80 }, { key: 'start', label: 'Opening cash', width: 130 }, { key: 'end', label: 'Closing cash', width: 130 }, { key: 'status', label: '', width: 90 }]}
        rows={(data ?? []).map(s => ({
          register: s.register.name, opened: <>{dayTime(s.openedAt)}<div style={{ fontSize: 12, color: '#64748B' }}>{s.openedBy}</div></>, closed: s.closedAt ? <>{dayTime(s.closedAt)}<div style={{ fontSize: 12, color: '#64748B' }}>{s.closedBy}</div></> : '—',
          sales: s._count.orders, start: aed(s.openingCash), end: s.closingCash == null ? '—' : aed(s.closingCash), status: <Badge label={s.status} color={s.status === 'open' ? '#10B981' : '#64748B'} />,
        }))} />
    </ListState>
  )
}
