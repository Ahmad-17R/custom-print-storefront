import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AdminOrderDetail } from './AdminOrderDetails'
import { Actions, Field, FormModal, Notice, Row, Select, SmallBtn, TextInput } from './ui'
import { useAuth } from '../lib/AuthContext'
import { aed, DARK, day } from '../lib/styles'
import { api, downloadAdminFile, errorText } from '../../lib/api'

const round = (n: number) => Math.round(n * 100) / 100
type Money = { total: string | number; amountPaid?: string | number | null; creditedAmount?: string | number | null; status?: string }
// What the customer still owes: credit notes lower the bill, and a cancelled order owes nothing
export const orderBalance = (o: Money) => ['cancelled', 'refunded'].includes(o.status ?? '') ? 0 : round(Number(o.total) - Number(o.creditedAmount ?? 0) - Number(o.amountPaid ?? 0))

const METHODS = [{ value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }, { value: 'bank_transfer', label: 'Bank transfer' }]
const words = (s: string) => s.replaceAll('_', ' ')

// Everything about the money of one online order: what came in, what went back, reminders and invoices
export function OrderMoney({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const paid = Number(order.amountPaid ?? 0), credited = Number(order.creditedAmount ?? 0), due = orderBalance(order)
  const [form, setForm] = useState<{ kind: 'pay' | 'refund'; amount: string; method: string; note: string; chequeNo: string; bankName: string; chequeDate: string } | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const set = (patch: Partial<NonNullable<typeof form>>) => setForm(f => f && { ...f, ...patch })
  const usual = METHODS.some(m => m.value === order.paymentMethod) ? order.paymentMethod! : 'cash'
  const open = (kind: 'pay' | 'refund') => setForm({ kind, amount: String(kind === 'pay' ? due : paid), method: kind === 'pay' ? 'cash' : usual, note: '', chequeNo: '', bankName: '', chequeDate: '' })
  const invoice = order.invoices?.find(i => i.type === 'invoice')
  const phone = order.contactPhone ?? order.customer?.phone

  const save = async () => {
    const f = form!
    if (f.kind === 'pay') await api.post(`/orders/${order.id}/payments`, { amount: Number(f.amount), method: f.method, note: f.note.trim() || undefined, type: 'installment', ...(f.method === 'cheque' ? { chequeNo: f.chequeNo, bankName: f.bankName, chequeDate: f.chequeDate || undefined } : {}) })
    else await api.post(`/orders/${order.id}/refund`, { amount: Number(f.amount), method: f.method, reason: f.note })
    setForm(null); onChanged()
  }
  const run = async (what: () => Promise<{ sent?: boolean; message: string } | void>) => {
    setMessage(null)
    try { const r = await what(); if (r) setMessage({ ok: r.sent !== false, text: r.message }) } catch (e) { setMessage({ ok: false, text: errorText(e) }) }
  }
  const remind = (channel: string) => run(() => api.post(`/orders/${order.id}/reminder`, { channel }))
  const pill = (label: string, value: string, color: string) => <div style={{ flex: 1, textAlign: 'center' }}><div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>{label}</div><div style={{ fontSize: 15, fontWeight: 800, color }}>{value}</div></div>

  return (
    <div style={{ padding: '14px 20px', borderTop: '1px solid #E2E8F0', fontSize: 13 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ margin: 0, fontSize: 13, color: DARK }}>Payments</h3>
        {order.requiresDeposit && <span style={{ fontSize: 11, fontWeight: 700, color: '#92400E', background: '#FEF3C7', padding: '2px 8px', borderRadius: 999 }}>Deposit order{Number(order.depositAmount) > 0 && paid < Number(order.depositAmount) ? ` · ${aed(order.depositAmount)} needed to start` : ''}</span>}
      </div>
      <div style={{ display: 'flex', gap: 8, padding: '10px 0', borderBlock: '1px solid #F1F5F9', marginBottom: 10 }}>
        {pill('Total', aed(order.total), DARK)}
        {credited > 0 && pill('Credited', aed(credited), '#7C3AED')}
        {pill('Received', aed(paid), '#047857')}
        {pill(due < 0 ? 'Owed to customer' : 'Still due', aed(Math.abs(due)), due > 0 ? '#DC2626' : due < 0 ? '#B45309' : '#047857')}
      </div>
      {order.payments?.map(p => {
        const back = Number(p.amount) < 0
        return <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12, color: '#475569', padding: '3px 0' }}>
          <span><span style={{ textTransform: 'capitalize' }}>{words(p.type)} · {words(p.method)}</span>{p.recordedBy ? ` · ${p.recordedBy.name}` : ''}{p.note ? ` · ${p.note}` : ''}</span>
          <span style={{ fontWeight: 600, whiteSpace: 'nowrap', color: back ? '#B91C1C' : undefined }}>{back ? '− ' : ''}{aed(Math.abs(Number(p.amount)))} · {day(p.paidAt)}</span>
        </div>
      })}
      {['cancelled', 'refunded'].includes(order.status) && paid > 0 && <div style={{ marginTop: 10 }}><Notice tone="warn">This order is {order.status}, but {aed(paid)} was received. Refund it, or it stays as credit for the customer.</Notice></div>}
      {message && <div style={{ marginTop: 10 }}><Notice tone={message.ok ? 'ok' : 'warn'}>{message.text}</Notice></div>}

      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Actions>
          {due > 0 && can('feature.record_payments') && <SmallBtn label="+ Record payment" onClick={() => open('pay')} />}
          {paid > 0 && can('feature.refunds') && <SmallBtn label="Refund" danger onClick={() => open('refund')} />}
          {due > 0 && <SmallBtn label="Email reminder" onClick={() => remind('email')} />}
          {due > 0 && phone && <SmallBtn label="WhatsApp reminder" onClick={() => remind('whatsapp')} />}
          {due > 0 && phone && <SmallBtn label="SMS reminder" onClick={() => remind('sms')} />}
        </Actions>
        {invoice && <Actions>
          <SmallBtn label={`Invoice ${invoice.invoiceNumber}`} onClick={() => navigate(`/admin/invoice/${order.id}`)} />
          <SmallBtn label="Email invoice" onClick={() => run(() => api.post(`/order-invoices/${invoice.id}/email`, {}))} />
          <SmallBtn label="PDF" onClick={() => run(() => downloadAdminFile(`/order-invoices/${invoice.id}/pdf`, `${invoice.invoiceNumber}.pdf`))} />
          {order.invoices!.filter(i => i.type === 'credit_note').map(i => <SmallBtn key={i.id} label={`Credit note ${i.invoiceNumber}`} onClick={() => run(() => downloadAdminFile(`/order-invoices/${i.id}/pdf`, `${i.invoiceNumber}.pdf`))} />)}
        </Actions>}
      </div>

      {form && <FormModal title={form.kind === 'pay' ? `Record payment: ${order.orderNumber}` : `Refund: ${order.orderNumber}`} danger={form.kind === 'refund'} saveLabel={form.kind === 'pay' ? 'Record payment' : 'Refund'} onClose={() => setForm(null)} onSave={save}>
        {form.kind === 'refund' && <Notice tone="info">{form.method === 'card' ? 'Money paid online goes back to the customer\'s card right away. A payment taken on your own card machine must be refunded on that machine too.' : 'This records that the money was given back. Hand over the cash or send the transfer yourself.'}{!['cancelled', 'refunded'].includes(order.status) && ' A credit note for the amount is made too.'}</Notice>}
        <Row>
          <Field label="Amount (AED)"><TextInput required type="number" min={0.01} step="0.01" max={form.kind === 'pay' ? due : paid} value={form.amount} onChange={e => set({ amount: e.target.value })} /></Field>
          <Field label="Method"><Select value={form.method} onChange={e => set({ method: e.target.value })} options={form.kind === 'pay' ? [...METHODS, { value: 'cheque', label: 'Cheque' }] : METHODS} /></Field>
        </Row>
        {form.method === 'cheque' && <Row>
          <Field label="Cheque number"><TextInput required value={form.chequeNo} onChange={e => set({ chequeNo: e.target.value })} /></Field>
          <Field label="Bank"><TextInput value={form.bankName} onChange={e => set({ bankName: e.target.value })} /></Field>
          <Field label="Cheque date"><TextInput type="date" value={form.chequeDate} onChange={e => set({ chequeDate: e.target.value })} /></Field>
        </Row>}
        <Field label={form.kind === 'pay' ? 'Note' : 'Reason'}><TextInput required={form.kind === 'refund'} minLength={form.kind === 'refund' ? 3 : undefined} value={form.note} onChange={e => set({ note: e.target.value })} /></Field>
      </FormModal>}
    </div>
  )
}
