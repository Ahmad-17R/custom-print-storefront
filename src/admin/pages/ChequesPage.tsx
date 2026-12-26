import { useState } from 'react'
import { AdminLayout, Badge, StatCard, StatGrid, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, SmallBtn, Tabs, TextInput, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { aed, day } from '../lib/styles'

type Status = 'in_hand' | 'cleared' | 'bounced'
interface Cheque { id: string; source: string; reference: string; customerName: string | null; chequeNo: string | null; bankName: string | null; chequeDate: string | null; amount: string; status: Status; statusAt: string | null; statusBy: string | null; note: string | null }
const LABEL: Record<Status, [string, string]> = { in_hand: ['In hand', '#F59E0B'], cleared: ['Cleared', '#10B981'], bounced: ['Bounced', '#EF4444'] }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })

export function ChequesPage() {
  const [status, setStatus] = useState<Status | 'all'>('in_hand')
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Cheque[]; summary: Partial<Record<Status, { count: number; amount: number }>> }>(`/cheques${status === 'all' ? '' : `?status=${status}`}`), status)
  const [act, setAct] = useState<{ kind: 'clear' | 'bounce'; cheque: Cheque } | null>(null)
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const sum = (s: Status) => data?.summary[s] ?? { count: 0, amount: 0 }
  const rows = data?.data ?? []
  const due = rows.filter(c => c.status === 'in_hand' && c.chequeDate && c.chequeDate.slice(0, 10) <= today())

  const save = async () => {
    await api.post(`/cheques/${act!.cheque.id}/${act!.kind}`, { note, ...(act!.kind === 'clear' ? { date } : {}) })
    setAct(null); reload()
  }
  const open = (kind: 'clear' | 'bounce', cheque: Cheque) => { setNote(''); setDate(today()); setAct({ kind, cheque }) }

  return (
    <AdminLayout title="Cheques">
      <StatGrid>
        {(['in_hand', 'cleared', 'bounced'] as const).map(s => <StatCard key={s} label={LABEL[s][0]} value={aed(sum(s).amount)} sub={`${sum(s).count} cheque${sum(s).count === 1 ? '' : 's'}`} color={LABEL[s][1]} />)}
      </StatGrid>
      <Tabs<Status | 'all'> value={status} onChange={setStatus} options={[{ value: 'in_hand', label: 'In hand' }, { value: 'cleared', label: 'Cleared' }, { value: 'bounced', label: 'Bounced' }, { value: 'all', label: 'All' }]} />
      {due.length > 0 && <Notice tone="warn">{due.length === 1 ? '1 cheque can be deposited now.' : `${due.length} cheques can be deposited now.`} Mark them cleared once the bank confirms the money.</Notice>}
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'No cheques here. A cheque appears when a payment is recorded with the method "Cheque".'}>
        <Table columns={[{ key: 'date', label: 'Cheque date', width: 120 }, { key: 'no', label: 'Cheque', width: 170 }, { key: 'who', label: 'Customer' }, { key: 'ref', label: 'For', width: 170 }, { key: 'amount', label: 'Amount', width: 130 }, { key: 'status', label: 'Status', width: 190 }, { key: 'actions', label: '', width: 170 }]}
          rows={rows.map(c => ({
            date: day(c.chequeDate), no: <>{c.chequeNo ?? '—'}<div style={{ fontSize: 12, color: '#64748B' }}>{c.bankName}</div></>, who: c.customerName ?? '—', ref: c.reference, amount: <strong>{aed(c.amount)}</strong>,
            status: <><Badge label={LABEL[c.status][0]} color={LABEL[c.status][1]} />{c.statusAt && <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>{day(c.statusAt)} · {c.statusBy}{c.note ? ` · ${c.note}` : ''}</div>}</>,
            actions: c.status === 'in_hand' ? <Actions><SmallBtn label="Cleared" onClick={() => open('clear', c)} /><SmallBtn label="Bounced" danger onClick={() => open('bounce', c)} /></Actions> : '',
          }))} />
      </ListState>
      {act && <FormModal title={act.kind === 'clear' ? 'Mark as cleared' : 'Mark as bounced'} danger={act.kind === 'bounce'} saveLabel={act.kind === 'clear' ? 'Money is in the bank' : 'Cheque bounced'} onClose={() => setAct(null)} onSave={save}>
        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>{aed(act.cheque.amount)} from {act.cheque.customerName ?? 'the customer'} for {act.cheque.reference}. {act.kind === 'clear' ? 'The amount moves from Cheques in Hand to the Bank account.' : `${act.cheque.reference} will show this amount as unpaid again.`} This can't be undone here.</p>
        {act.kind === 'clear' && <Field label="Day the bank cleared it"><TextInput type="date" required max={today()} value={date} onChange={e => setDate(e.target.value)} /></Field>}
        <Field label="Note"><TextInput value={note} onChange={e => setNote(e.target.value)} placeholder={act.kind === 'clear' ? 'Deposit slip number' : 'Reason given by the bank'} /></Field>
      </FormModal>}
    </AdminLayout>
  )
}
