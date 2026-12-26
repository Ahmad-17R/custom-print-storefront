import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { confirmPayment, errorText, fetchDepositPolicy, payOrder, type CustomerOrder } from '../../lib/api'

const aed = (n: number) => `AED ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const btn = (primary: boolean): React.CSSProperties => ({ background: primary ? '#1D4ED8' : '#fff', color: primary ? '#fff' : '#1D4ED8', border: '1px solid #1D4ED8', borderRadius: 9, padding: '11px 18px', fontSize: 14, fontWeight: 700, cursor: 'pointer' })

// Sends the customer to the card page. Card details are typed there and never touch this site.
export async function goToCardPage(orderId: string, token: string, full = false) {
  const { url } = await payOrder(orderId, token, full)
  window.location.assign(url)
}

// What is still due on an order and how to pay it. Also handles the way back from the card page.
export function OrderPay({ order, token, onChange }: { order: CustomerOrder; token: string; onChange: () => void }) {
  const [params, setParams] = useSearchParams()
  const [cards, setCards] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'ok' | 'warn' | 'info'; text: string } | null>(null)
  const checked = useRef('')

  useEffect(() => { fetchDepositPolicy().then(p => setCards(p.onlinePayments)).catch(() => {}) }, [])

  const result = params.get('payment'), sessionId = params.get('session_id') ?? ''
  useEffect(() => {
    if (!result || checked.current === result + sessionId) return
    checked.current = result + sessionId
    const clear = () => setParams({}, { replace: true })
    if (result !== 'success' || !sessionId) { setNote({ tone: 'warn', text: 'The card payment was not completed. Nothing was charged. You can try again below.' }); clear(); return }
    // The bank's answer can take a few seconds, so ask a few times before giving up
    const ask = async (tries: number): Promise<void> => {
      setNote({ tone: 'info', text: 'Checking your payment…' })
      const { status } = await confirmPayment(order.id, token, sessionId)
      if (status === 'pending' && tries > 1) { await new Promise(r => setTimeout(r, 2500)); return ask(tries - 1) }
      setNote(status === 'paid' ? { tone: 'ok', text: 'Payment received. Thank you!' }
        : status === 'pending' ? { tone: 'info', text: 'Your bank is still working on this payment. This page and your email will show it as soon as it arrives. Please don\'t pay twice.' }
        : { tone: 'warn', text: 'The card payment did not go through. Nothing was charged. You can try again below.' })
      onChange()
    }
    ask(5).catch(e => setNote({ tone: 'warn', text: `We could not check the payment (${errorText(e)}). Refresh this page in a minute before you pay again.` })).finally(clear)
  }, [result, sessionId, order.id, token, onChange, setParams])

  const due = order.balanceDue ?? 0, dueNow = order.dueNow ?? due, paid = Number(order.amountPaid ?? 0)
  const open = due > 0 && !['cancelled', 'refunded'].includes(order.status)
  const pay = async (full: boolean) => {
    setBusy(true); setNote(null)
    try { await goToCardPage(order.id, token, full) } catch (e) { setNote({ tone: 'warn', text: errorText(e) }); setBusy(false) }
  }
  const color = { ok: ['#F0FDF4', '#166534'], warn: ['#FFFBEB', '#92400E'], info: ['#EFF6FF', '#1E40AF'] }
  if (!open && !note) return null

  return (
    <section aria-label="Payment" style={{ background: '#fff', border: `1px solid ${open ? '#93C5FD' : '#E2E8F0'}`, borderRadius: 12, padding: 20, marginBottom: 13 }}>
      {note && <div role="status" style={{ background: color[note.tone][0], color: color[note.tone][1], borderRadius: 9, padding: '11px 14px', fontSize: 14, marginBottom: open ? 14 : 0 }}>{note.text}</div>}
      {open && <>
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>Payment</h2>
        <div style={{ display: 'grid', gap: 6, fontSize: 14, marginBottom: 14 }}>
          {paid > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Paid so far</span><span>{aed(paid)}</span></div>}
          {dueNow > 0 && dueNow < due && <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#1D4ED8' }}><span>Deposit due now</span><span>{aed(dueNow)}</span></div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}><span>{dueNow > 0 && dueNow < due ? 'Total still to pay' : 'Still to pay'}</span><span>{aed(due)}</span></div>
        </div>
        {order.status === 'pending' && dueNow > 0 && <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569', lineHeight: 1.6 }}>We start on your order once {dueNow < due ? 'the deposit' : 'the payment'} arrives.</p>}
        {order.paymentMethod === 'cash_on_delivery' && dueNow === due && order.status !== 'pending' && <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569', lineHeight: 1.6 }}>You can pay when your order is delivered{cards ? ', or by card now' : ''}.</p>}
        {cards && <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
          {dueNow > 0 && dueNow < due && <button type="button" style={btn(true)} disabled={busy} onClick={() => pay(false)}>{busy ? 'Opening the card page…' : `Pay deposit by card · ${aed(dueNow)}`}</button>}
          <button type="button" style={btn(!(dueNow > 0 && dueNow < due))} disabled={busy} onClick={() => pay(true)}>{busy ? 'Opening the card page…' : `Pay by card · ${aed(due)}`}</button>
        </div>}
        {(order.paymentMethod === 'bank_transfer' || (!cards && order.status === 'pending')) && <div style={{ marginTop: cards ? 16 : 0, background: '#F8FAFC', borderRadius: 9, padding: 14, fontSize: 13.5, lineHeight: 1.7 }}>
          <strong>Pay by bank transfer</strong>
          {order.bankDetails ? <div style={{ whiteSpace: 'pre-wrap' }}>{order.bankDetails}</div> : <div>Our team will send you the bank details.</div>}
          <div>Reference: <strong>{order.orderNumber}</strong></div>
        </div>}
      </>}
    </section>
  )
}
