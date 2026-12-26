import { useState } from 'react'
import { AdminLayout, Badge, Btn, SearchInput, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Row, Select, SmallBtn, TextInput, useLoad } from '../components/ui'
import { api } from '../../lib/api'

interface Named { id: string; name: string }
interface Account { id: string; bankName: string; accountNumber: string; iban: string | null; currency: string; isActive: boolean; warehouseId: string; warehouse: Named }
type Form = { id?: string; bankName: string; accountNumber: string; iban: string; currency: string; isActive: boolean; warehouseId: string }
const CURRENCIES = ['AED', 'USD', 'EUR', 'GBP', 'SAR', 'QAR', 'KWD', 'BHD']

export function BankAccountsPage() {
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.get<{ data: Account[] }>('/bank-accounts?pageSize=200').then(r => r.data), api.get<{ data: Named[] }>('/warehouses?pageSize=200').then(r => r.data)]), 'bank-accounts')
  const [accounts, warehouses] = data ?? [[], []]
  const [q, setQ] = useState('')
  const [form, setForm] = useState<Form | null>(null)
  const [remove, setRemove] = useState<Account | null>(null)
  const set = (patch: Partial<Form>) => setForm(f => f && { ...f, ...patch })
  const rows = accounts.filter(a => `${a.bankName} ${a.accountNumber} ${a.iban ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  const save = async () => {
    const { id, ...body } = form!
    if (id) await api.patch(`/bank-accounts/${id}`, { ...body, iban: body.iban || null }); else await api.post('/bank-accounts', { ...body, iban: body.iban || null })
    setForm(null); reload()
  }
  return (
    <AdminLayout title="Bank Accounts" actions={<><SearchInput value={q} onChange={setQ} placeholder="Bank, account or IBAN…" /><Btn label="+ Add Account" onClick={() => setForm({ bankName: '', accountNumber: '', iban: '', currency: 'AED', isActive: true, warehouseId: warehouses[0]?.id ?? '' })} /></>}>
      <Notice tone="info">A list of your accounts. The money in the bank is in Chart of Accounts (1002). Bank details for customers are under Settings.</Notice>
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'No bank accounts yet.'}>
        <Table columns={[{ key: 'bank', label: 'Bank' }, { key: 'account', label: 'Account number' }, { key: 'iban', label: 'IBAN' }, { key: 'currency', label: 'Currency', width: 90 }, { key: 'warehouse', label: 'Warehouse' }, { key: 'status', label: 'Status', width: 90 }, { key: 'actions', label: '', width: 130 }]}
          rows={rows.map(a => ({
            bank: a.bankName, account: a.accountNumber, iban: a.iban ?? '—', currency: a.currency, warehouse: a.warehouse.name, status: <Badge label={a.isActive ? 'Active' : 'Inactive'} color={a.isActive ? '#10B981' : '#64748B'} />,
            actions: <Actions><SmallBtn label="Edit" onClick={() => setForm({ id: a.id, bankName: a.bankName, accountNumber: a.accountNumber, iban: a.iban ?? '', currency: a.currency, isActive: a.isActive, warehouseId: a.warehouse.id })} /><SmallBtn label="Delete" danger onClick={() => setRemove(a)} /></Actions>,
          }))} />
      </ListState>
      {form && <FormModal title={form.id ? 'Edit bank account' : 'Add bank account'} onClose={() => setForm(null)} onSave={save}>
        <Row><Field label="Bank"><TextInput required autoFocus value={form.bankName} onChange={e => set({ bankName: e.target.value })} /></Field><Field label="Currency"><Select value={form.currency} onChange={e => set({ currency: e.target.value })} options={CURRENCIES.map(c => ({ value: c, label: c }))} /></Field></Row>
        <Field label="Account number"><TextInput required value={form.accountNumber} onChange={e => set({ accountNumber: e.target.value })} /></Field>
        <Field label="IBAN"><TextInput value={form.iban} onChange={e => set({ iban: e.target.value })} /></Field>
        {!form.id && <Field label="Warehouse"><Select required value={form.warehouseId} onChange={e => set({ warehouseId: e.target.value })} options={[{ value: '', label: 'Choose…' }, ...warehouses.map(w => ({ value: w.id, label: w.name }))]} /></Field>}
        <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={form.isActive} onChange={e => set({ isActive: e.target.checked })} /> Active</label>
      </FormModal>}
      {remove && <FormModal title="Delete this account?" danger saveLabel="Delete" onClose={() => setRemove(null)} onSave={async () => { await api.delete(`/bank-accounts/${remove.id}`); setRemove(null); reload() }}><p style={{ margin: 0, fontSize: 13.5 }}>{remove.bankName}, {remove.accountNumber}</p></FormModal>}
    </AdminLayout>
  )
}
