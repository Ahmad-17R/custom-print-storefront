import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AdminLayout, Btn, StatCard, StatGrid } from '../components/AdminLayout'
import { api, errorText } from '../../lib/api'
import { useAuth } from '../lib/AuthContext'
import { RecordDepositModal } from '../components/CustomerHistory'
import { printInvoiceById } from '../lib/invoicePrint'
import { DocButtons } from '../components/DocButtons'
import { applyVat, priceFor, useCustomerPricing, useVatConfig, vatLabel, type CustomerPricing, type VatConfig } from '../lib/tax'

// Net / VAT / total lines under an order's products (same maths as the server)
function VatSummary({ lines, cfg, treatment }: { lines: number; cfg: VatConfig | null; treatment: string }) {
  const p = applyVat(lines, cfg, treatment)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 2, fontSize: 12, color: '#64748B', marginBottom: 6 }}>
      <span>Net (excl. VAT)</span><span>AED {fmt(p.net)}</span>
      <span>{vatLabel(cfg, treatment)}</span><span>AED {fmt(p.vat)}</span>
    </div>
  )
}

// "Freelancer rate — 10% off" badge for the chosen customer
function RateBadge({ pricing }: { pricing: CustomerPricing | null }) {
  if (!pricing || (!pricing.group && pricing.vatTreatment === 'standard')) return null
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
      {pricing.group && <span style={{ fontSize: 11, fontWeight: 600, background: '#ECFDF5', color: '#047857', padding: '2px 8px', borderRadius: 999 }}>{pricing.group.name} rate{pricing.group.discountPercent > 0 ? ` — ${pricing.group.discountPercent}% off` : ''} · prices pre-filled</span>}
      {pricing.vatTreatment !== 'standard' && <span style={{ fontSize: 11, fontWeight: 600, background: '#FEF3C7', color: '#92400E', padding: '2px 8px', borderRadius: 999 }}>{pricing.vatTreatment === 'exempt' ? 'VAT exempt' : 'Zero-rated'} — no VAT</span>}
    </div>
  )
}

const FONT  = "'Poppins', system-ui, sans-serif"
const DARK  = '#0F172A'
const BLUE  = '#3B82F6'
const GREEN = '#10B981'

const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13, fontFamily: FONT, boxSizing: 'border-box', outline: 'none' }
const lbl = (t: string) => <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 4 }}>{t}</span>
const fmt = (n: string | number) => Number(n).toFixed(2)

// Payment methods + the extra fields each one captures (UAE-common set).
type MethodField = { key: string; label: string; type?: string; maxLength?: number; placeholder?: string }
const PAY_METHODS: { value: string; label: string; fields: MethodField[] }[] = [
  { value: 'cash',          label: 'Cash',                     fields: [] },
  { value: 'card',          label: 'Card (Credit/Debit)',      fields: [{ key: 'last4', label: 'Card last 4 digits', maxLength: 4, placeholder: '1234' }, { key: 'authCode', label: 'Approval / auth code' }] },
  { value: 'bank_transfer', label: 'Bank Transfer',            fields: [{ key: 'reference', label: 'Transfer reference' }, { key: 'bankName', label: 'Bank name' }] },
  { value: 'cheque',        label: 'Cheque',                   fields: [{ key: 'chequeNo', label: 'Cheque number' }, { key: 'bankName', label: 'Bank name' }, { key: 'chequeDate', label: 'Cheque date', type: 'date' }] },
  { value: 'gift_card',     label: 'Gift Card / Store Credit', fields: [{ key: 'cardCode', label: 'Gift card / voucher code' }] },
  { value: 'apple_pay',     label: 'Apple Pay',                fields: [{ key: 'reference', label: 'Transaction ref (optional)' }] },
  { value: 'google_pay',    label: 'Google Pay',               fields: [{ key: 'reference', label: 'Transaction ref (optional)' }] },
  { value: 'samsung_pay',   label: 'Samsung Pay',              fields: [{ key: 'reference', label: 'Transaction ref (optional)' }] },
]
const methodLabel = (v: string) => PAY_METHODS.find(m => m.value === v)?.label ?? v.replace(/_/g, ' ')
const MethodOptions = () => <>{PAY_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}</>

// Conditional inputs for the selected method; writes into a details object.
function MethodFields({ method, details, onChange }: { method: string; details: Record<string, string>; onChange: (d: Record<string, string>) => void }) {
  const fields = PAY_METHODS.find(m => m.value === method)?.fields ?? []
  if (!fields.length) return null
  return (
    <div style={{ display: 'grid', gridTemplateColumns: fields.length > 1 ? '1fr 1fr' : '1fr', gap: 10, marginTop: 10, padding: 10, background: '#F8FAFC', borderRadius: 8 }}>
      {fields.map(f => (
        <label key={f.key} style={{ gridColumn: f.type === 'date' ? '1/-1' : undefined }}>{lbl(f.label)}
          <input type={f.type ?? 'text'} maxLength={f.maxLength} value={details[f.key] ?? ''} placeholder={f.placeholder}
            onChange={e => onChange({ ...details, [f.key]: e.target.value })} style={inp} />
        </label>
      ))}
    </div>
  )
}
const cleanDetails = (d: Record<string, string>) => {
  const e = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, (v ?? '').trim()]).filter(([, v]) => v))
  return Object.keys(e).length ? e : undefined
}

// ── Interfaces ────────────────────────────────────────────────────────────────
export interface Customer { id: string; name: string; phone?: string; email?: string; company?: string }
export interface Product { id: string; name: string; basePrice?: number | string }
export interface Supplier { id: string; name: string }
export interface Material { id: string; name: string; unit: string }

interface SaleFieldValue { id: string; fieldLabel: string; displayValue: string; priceModifier: string | number }
interface SaleItem { id: string; productId: string; productName: string; quantity: number; unitPrice: number; total: number; customization?: string; product?: Product; fieldValues?: SaleFieldValue[] }
interface Payment  { id: string; amount: number; type: string; method: string; methodDetails?: Record<string, string> | null; note?: string; paidAt: string; recordedBy?: { name: string } | null }
interface JobMaterial { id: string; name: string; materialId?: string; quantity: number; unitCost: number; totalCost: number; note?: string }
interface Job {
  id: string; stepName: string; status: string; sortOrder: number
  itemId?: string; productName?: string
  type: string; supplierId?: string; supplierCost?: number; supplierStatus?: string; note?: string
  assignedToId?: string
  assignedTo?: { id: string; name: string; jobTitle?: string }
  supplier?: { id: string; name: string }
  materials: JobMaterial[]
}
export interface Worker { id: string; name: string; jobTitle?: string; activeJobs: number }
export interface Warehouse { id: string; name: string }
interface Sale {
  id: string; saleNumber: string; status: string; totalAmount: number; advancePaid: number; dueDate?: string; note?: string; createdAt: string
  handlingWarehouseId?: string | null
  processedBy?: { name: string } | null
  customer: Customer; items: SaleItem[]; payments: Payment[]; jobs: Job[]
  _count: { items: number; payments: number }
}
interface SaleRow {
  id: string; saleNumber: string; status: string; totalAmount: number; advancePaid: number; createdAt: string
  customer: { id: string; name: string; phone?: string }
  _count: { items: number; jobs: number }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  pending:          { bg: '#FEF9C3', color: '#854D0E' },
  confirmed:        { bg: '#DBEAFE', color: '#1E40AF' },
  in_production:    { bg: '#EDE9FE', color: '#5B21B6' },
  ready_for_pickup: { bg: '#D1FAE5', color: '#065F46' },
  completed:        { bg: '#F0FDF4', color: '#166534' },
  cancelled:        { bg: '#FEE2E2', color: '#991B1B' },
}
const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending', confirmed: 'Confirmed', in_production: 'In Production',
  ready_for_pickup: 'Ready for Pickup', completed: 'Completed', cancelled: 'Cancelled',
}
const SUPPLIER_STATUS_OPTS = [
  { value: 'waiting_to_send',       label: 'Waiting to Send' },
  { value: 'sent_to_supplier',      label: 'Sent to Supplier' },
  { value: 'received_from_supplier',label: 'Received from Supplier' },
]
const STEP_STATUS_OPTS = ['pending', 'in_progress', 'done']

function StatusPill({ status }: { status: string }) {
  const s = STATUS_COLORS[status] ?? { bg: '#F1F5F9', color: '#64748B' }
  return <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: s.bg, color: s.color }}>{STATUS_LABELS[status] ?? status}</span>
}

function StepBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string; label: string }> = {
    pending:     { bg: '#F1F5F9', color: '#94A3B8', label: 'Pending' },
    in_progress: { bg: '#FEF3C7', color: '#92400E', label: 'In Progress' },
    done:        { bg: '#D1FAE5', color: '#065F46', label: 'Done' },
  }
  const s = map[status] ?? map.pending
  return <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: s.bg, color: s.color }}>{s.label}</span>
}

// ── Per-item configurator fields (mirrors the online product options) ──────────
interface PField { id: string; label: string; type: string; isRequired: boolean; placeholder?: string | null; options: { id: string; label: string; value: string; priceModifier: string }[] }

function ItemFields({ productId, selections, onChange, onModifierTotal }: { productId: string; selections: Record<string, string | string[]>; onChange: (s: Record<string, string | string[]>) => void; onModifierTotal?: (total: number) => void }) {
  const [fields, setFields] = useState<PField[] | null>(null)
  useEffect(() => {
    let cancelled = false
    setFields(null)
    // Always fetch fresh so fields added in the admin appear immediately (no stale cache).
    api.get<PField[]>(`/products/${productId}/fields`).then(f => { if (!cancelled) setFields(f) }).catch(() => { if (!cancelled) setFields([]) })
    return () => { cancelled = true }
  }, [productId])

  // Sum the price modifiers of the currently-selected options and report upward.
  useEffect(() => {
    if (!fields || !onModifierTotal) return
    let total = 0
    for (const f of fields) {
      if (!['dropdown', 'radio', 'checkbox'].includes(f.type)) continue
      const sel = selections[f.id]
      const vals = Array.isArray(sel) ? sel : sel ? [sel] : []
      for (const v of vals) { const o = f.options.find(x => x.value === v); if (o) total += Number(o.priceModifier) || 0 }
    }
    onModifierTotal(total)
  }, [fields, selections]) // eslint-disable-line react-hooks/exhaustive-deps

  if (fields === null) return <div style={{ fontSize: 11, color: '#94A3B8', padding: '4px 0' }}>Loading options…</div>
  if (fields.length === 0) return null
  const set = (fid: string, v: string | string[]) => onChange({ ...selections, [fid]: v })
  const s = (fid: string) => selections[fid]

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8, padding: 10, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 8 }}>
      {fields.map(f => (
        <label key={f.id} style={{ fontSize: 11 }}>
          <span style={{ fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 3 }}>{f.label}{f.isRequired ? ' *' : ''}</span>
          {(f.type === 'dropdown' || f.type === 'radio') && (
            <select value={(s(f.id) as string) ?? ''} onChange={e => set(f.id, e.target.value)} style={inp}>
              <option value="">—</option>
              {f.options.map(o => <option key={o.id} value={o.value}>{o.label}{Number(o.priceModifier) ? ` (+${o.priceModifier})` : ''}</option>)}
            </select>
          )}
          {f.type === 'checkbox' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {f.options.map(o => {
                const arr = Array.isArray(s(f.id)) ? s(f.id) as string[] : []
                const on = arr.includes(o.value)
                return <label key={o.id} style={{ display: 'flex', gap: 4, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={on} onChange={() => set(f.id, on ? arr.filter(x => x !== o.value) : [...arr, o.value])} />{o.label}</label>
              })}
            </div>
          )}
          {f.type === 'textarea' && <textarea value={(s(f.id) as string) ?? ''} onChange={e => set(f.id, e.target.value)} rows={2} placeholder={f.placeholder ?? ''} style={{ ...inp, resize: 'vertical' }} />}
          {!['dropdown', 'radio', 'checkbox', 'textarea'].includes(f.type) && (
            <input type={f.type === 'number' ? 'number' : 'text'} value={(s(f.id) as string) ?? ''} onChange={e => set(f.id, e.target.value)} placeholder={f.placeholder ?? ''} style={inp} />
          )}
        </label>
      ))}
    </div>
  )
}

// ── New Sale Modal ────────────────────────────────────────────────────────────
// ── Customer deposits (credit) ────────────────────────────────────────────────
interface OpenDeposit { id: string; depositNo: string; amount: string; remaining: number; createdAt: string; note: string | null; sourceSale: { saleNumber: string } | null }
interface CreditInfo { available: number; open: OpenDeposit[] }
const getCredit = (customerId: string) => api.get<CreditInfo>(`/customer-deposits/customer/${customerId}`)

// Use the customer's open deposits oldest-first until `amount` is covered
async function applyCredit(saleId: string, open: OpenDeposit[], amount: number) {
  let left = Math.round(amount * 100) / 100
  for (const d of open) {
    if (left <= 0) break
    const use = Math.min(left, d.remaining)
    if (use <= 0) continue
    await api.post('/customer-deposits/apply', { saleId, depositId: d.id, amount: use })
    left = Math.round((left - use) * 100) / 100
  }
}

function ApplyDepositModal({ sale, credit, onClose, onSaved }: { sale: Sale; credit: CreditInfo; onClose: () => void; onSaved: () => void }) {
  const balance = Math.max(0, Number(sale.totalAmount) - Number(sale.advancePaid))
  const [depositId, setDepositId] = useState(credit.open[0]?.id ?? '')
  const chosen = credit.open.find(d => d.id === depositId)
  const [amount, setAmount] = useState(String(Math.min(balance, credit.open[0]?.remaining ?? 0).toFixed(2)))
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  const pick = (id: string) => {
    setDepositId(id)
    const d = credit.open.find(x => x.id === id)
    if (d) setAmount(String(Math.min(balance, d.remaining).toFixed(2)))
  }
  const save = async () => {
    const amt = parseFloat(amount)
    if (!chosen) return setErr('Choose a deposit')
    if (!amt || amt <= 0) return setErr('Enter an amount')
    if (amt > chosen.remaining + 0.001) return setErr(`Only AED ${fmt(chosen.remaining)} left on ${chosen.depositNo}`)
    if (amt > balance + 0.001) return setErr(`Balance due is only AED ${fmt(balance)}`)
    setSaving(true)
    try { await api.post('/customer-deposits/apply', { saleId: sale.id, depositId, amount: amt }); onSaved(); onClose() }
    catch (e) { setErr(errorText(e)) }
    finally { setSaving(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 12, padding: 26, width: 440, maxWidth: '100%', fontFamily: FONT }}>
        <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 700, color: DARK }}>Apply Deposit</h3>
        <p style={{ margin: '0 0 14px', fontSize: 12, color: '#64748B' }}>{sale.customer.name} has AED {fmt(credit.available)} in deposits / credit from earlier. Balance due on {sale.saleNumber}: <b>AED {fmt(balance)}</b></p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {credit.open.map(d => (
            <label key={d.id} style={{ display: 'flex', gap: 10, alignItems: 'center', border: `1px solid ${d.id === depositId ? BLUE : '#E2E8F0'}`, borderRadius: 8, padding: '8px 10px', cursor: 'pointer' }}>
              <input type="radio" checked={d.id === depositId} onChange={() => pick(d.id)} />
              <div style={{ flex: 1, fontSize: 13 }}>
                <b>{d.depositNo}</b> <span style={{ color: '#64748B', fontSize: 12 }}>· {d.createdAt.slice(0, 10)}{d.sourceSale ? ` · from cancelled ${d.sourceSale.saleNumber}` : ''}</span>
                {d.note && <div style={{ fontSize: 11, color: '#94A3B8' }}>{d.note}</div>}
              </div>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#7C3AED' }}>AED {fmt(d.remaining)}</span>
            </label>
          ))}
        </div>
        <label>{lbl('Amount to apply (AED)')}<input type="number" min={0} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={inp} /></label>
        {err && <div style={{ color: '#EF4444', fontSize: 12, marginTop: 10 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <Btn label="Cancel" variant="secondary" onClick={onClose} />
          <Btn label={saving ? 'Applying…' : 'Apply to Order'} onClick={save} />
        </div>
      </div>
    </div>
  )
}

function NewSaleModal({ customers, products, onClose, onSaved }: {
  customers: Customer[]; products: Product[]; onClose: () => void; onSaved: () => void
}) {
  const [customerId, setCustomer] = useState('')
  const [note,       setNote]     = useState('')
  const [dueDate,    setDue]      = useState('')
  const [advAmt,     setAdv]      = useState('')
  const [advMethod,  setAdvM]     = useState('cash')
  const [advDetails, setAdvDetails] = useState<Record<string, string>>({})
  const [items,      setItems]    = useState<{ productId: string; quantity: number; unitPrice: number; basePrice: number; customization: string; selections: Record<string, string | string[]> }[]>([])
  const [discount,   setDiscount] = useState('')
  const [err,        setErr]      = useState('')
  const [saving,     setSaving]   = useState(false)
  const [credit,     setCredit]   = useState<CreditInfo | null>(null)
  const [useCredit,  setUseCredit] = useState('')
  const vatCfg  = useVatConfig()
  const pricing = useCustomerPricing(customerId || null)

  // Customer chosen / changed → their special rates fill the prices (still editable)
  useEffect(() => {
    if (pricing) setItems(prev => prev.map(i => {
      const rate = priceFor(pricing, i.productId)
      return rate ? { ...i, basePrice: rate, unitPrice: Math.round((rate + (i.unitPrice - i.basePrice)) * 100) / 100 } : i
    }))
  }, [pricing])

  // Deposit / credit the customer already left with us (e.g. paid earlier, order confirmed by phone)
  useEffect(() => {
    setCredit(null); setUseCredit('')
    if (customerId) getCredit(customerId).then(setCredit).catch(() => {})
  }, [customerId])

  const { user, can } = useAuth()
  const [allowDiscount, setAllowDiscount] = useState(false)
  useEffect(() => { api.get<{ settings: Record<string, string> }>('/settings').then(r => setAllowDiscount(r.settings?.allowEmployeeDiscount === 'true')).catch(() => {}) }, [])
  const canDiscount = !!user?.isOwner || (allowDiscount && can('feature.discounts')) || allowDiscount

  const priceOf = (pid: string) => Number(products.find(p => p.id === pid)?.basePrice ?? 0) || 0
  const addItem = () => {
    const pid = products.find(p => !items.find(i => i.productId === p.id))?.id ?? products[0]?.id
    if (pid) { const rate = priceFor(pricing, pid) || priceOf(pid); setItems(prev => [...prev, { productId: pid, quantity: 1, unitPrice: rate, basePrice: rate, customization: '', selections: {} }]) }
  }
  const removeItem = (idx: number) => setItems(p => p.filter((_, i) => i !== idx))
  const setItem = (idx: number, key: string, val: unknown) => setItems(p => p.map((it, i) => i === idx ? { ...it, [key]: val } : it))
  // Product changed → reset price/selections to the new product's price (customer's special rate if they have one).
  const changeProduct = (idx: number, pid: string) => { const rate = priceFor(pricing, pid) || priceOf(pid); setItems(p => p.map((it, i) => i === idx ? { ...it, productId: pid, basePrice: rate, unitPrice: rate, selections: {} } : it)) }
  // Selected options changed → unit price = base price + option modifiers.
  const setModifiers = (idx: number, modTotal: number) => setItems(p => p.map((it, i) => i === idx ? { ...it, unitPrice: Math.round((it.basePrice + modTotal) * 100) / 100 } : it))

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
  const discountVal = Math.max(0, Math.min(subtotal, parseFloat(discount) || 0))
  // Discount comes off the lines, then VAT is applied (same maths as the server)
  const linesTotal = Math.round((subtotal - discountVal) * 100) / 100
  const total = applyVat(linesTotal, vatCfg, pricing?.vatTreatment ?? 'standard').total
  const advance = parseFloat(advAmt) || 0
  const creditUse = parseFloat(useCredit) || 0

  const save = async () => {
    if (!customerId) return setErr('Select a customer')
    if (!items.length) return setErr('Add at least one product')
    if (items.some(i => i.unitPrice <= 0)) return setErr('Set price for all items')
    if (creditUse > (credit?.available ?? 0) + 0.001) return setErr(`Customer only has AED ${fmt(credit?.available ?? 0)} credit`)
    if (advance + creditUse > total + 0.001) return setErr('Advance + deposit used cannot be more than the order total')
    setSaving(true)
    try {
      const payload = items.map(i => ({
        productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, customization: i.customization,
        selections: Object.entries(i.selections).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0)).map(([fieldId, value]) => ({ fieldId, value })),
      }))
      const sale = await api.post<{ id: string }>('/walk-in-sales', { customerId, note, dueDate, advanceAmount: advance, advanceMethod: advMethod, advanceDetails: advance > 0 ? cleanDetails(advDetails) : undefined, discount: canDiscount ? discountVal : 0, items: payload })
      if (creditUse > 0 && credit) {
        try { await applyCredit(sale.id, credit.open, creditUse) }
        catch (e) { alert(`Order created, but the deposit could not be applied: ${errorText(e)}. Apply it from the order.`) }
      }
      onSaved(); onClose()
    } catch (e) { setErr(errorText(e)) }
    finally { setSaving(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
      <div style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 640, fontFamily: FONT, padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: DARK }}>New Walk-in Sale</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 22, cursor: 'pointer', color: '#94A3B8' }}>×</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
          <label style={{ gridColumn: '1 / -1' }}>
            {lbl('Customer *')}
            <select value={customerId} onChange={e => setCustomer(e.target.value)} style={inp}>
              <option value="">— select customer —</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
            </select>
            {customerId && <RateBadge pricing={pricing} />}
          </label>
          <label>{lbl('Due Date')}<input type="date" value={dueDate} onChange={e => setDue(e.target.value)} style={inp} /></label>
          <label>{lbl('Note')}<input value={note} onChange={e => setNote(e.target.value)} placeholder="Order notes…" style={inp} /></label>
        </div>

        {/* Products */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: DARK }}>Products</span>
            <Btn label="+ Add Product" variant="secondary" onClick={addItem} />
          </div>
          {items.length === 0 && <div style={{ textAlign: 'center', padding: '16px 0', color: '#94A3B8', fontSize: 13 }}>No products yet</div>}
          <div style={{ maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
          {items.map((it, idx) => (
            <div key={idx} style={{ background: '#F8FAFC', borderRadius: 10, padding: '12px 14px', marginBottom: 8, border: '1px solid #F1F5F9' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 90px', gap: 8, marginBottom: 8 }}>
                <select value={it.productId} onChange={e => changeProduct(idx, e.target.value)} style={inp}>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input type="number" min={1} value={it.quantity} onChange={e => setItem(idx, 'quantity', Number(e.target.value))} placeholder="Qty" style={inp} />
                <input type="number" min={0} step="0.01" value={it.unitPrice || ''} onChange={e => setItem(idx, 'unitPrice', parseFloat(e.target.value) || 0)} placeholder="Price" style={inp} />
              </div>
              {pricing?.prices[it.productId]?.special && (
                <div style={{ fontSize: 11, color: '#047857', marginBottom: 6 }}>Special rate AED {fmt(pricing.prices[it.productId].price)} (catalogue AED {fmt(pricing.prices[it.productId].base)})</div>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <input value={it.customization} onChange={e => setItem(idx, 'customization', e.target.value)} placeholder="Customization notes…" style={{ ...inp, flex: 1 }} />
                <button onClick={() => removeItem(idx)} style={{ border: 'none', background: '#FEE2E2', color: '#DC2626', borderRadius: 8, padding: '0 12px', cursor: 'pointer', fontSize: 16 }}>×</button>
              </div>
              <ItemFields productId={it.productId} selections={it.selections} onChange={sel => setItem(idx, 'selections', sel)} onModifierTotal={t => setModifiers(idx, t)} />
            </div>
          ))}
          </div>
        </div>

        {/* Discount (owner-gated) */}
        {canDiscount && (
          <div style={{ background: '#FFFBEB', borderRadius: 10, padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#92400E' }}>Discount (AED)</label>
              <input type="number" min={0} step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0.00" style={{ ...inp, width: 140 }} />
            </div>
            {discountVal > 0 && <div style={{ fontSize: 11, color: '#92400E', marginTop: 6 }}>Subtotal AED {fmt(subtotal)} − discount AED {fmt(discountVal)} = <strong>AED {fmt(linesTotal)}</strong></div>}
          </div>
        )}

        {/* Deposit / credit from earlier */}
        {credit && credit.available > 0 && (
          <div style={{ background: '#F5F3FF', border: '1px solid #DDD6FE', borderRadius: 10, padding: 14, marginBottom: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#5B21B6', marginBottom: 6 }}>Customer has AED {fmt(credit.available)} deposit credit</div>
            <div style={{ fontSize: 12, color: '#6D28D9', marginBottom: 8 }}>{credit.open.map(d => `${d.depositNo} (AED ${fmt(d.remaining)})`).join(' · ')}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="number" min={0} step="0.01" value={useCredit} onChange={e => setUseCredit(e.target.value)} placeholder="Amount to use" style={{ ...inp, maxWidth: 180 }} />
              <Btn label="Use max" variant="secondary" onClick={() => setUseCredit(String(Math.min(credit.available, Math.max(0, total - advance)).toFixed(2)))} />
            </div>
          </div>
        )}

        {/* Advance payment */}
        <div style={{ background: '#F0FDF4', borderRadius: 10, padding: 14, marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#065F46', marginBottom: 10 }}>Advance Payment</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>{lbl('Amount (AED)')}
              <input type="number" min={0} step="0.01" value={advAmt} onChange={e => setAdv(e.target.value)} placeholder="0.00" style={inp} />
            </label>
            <label>{lbl('Method')}
              <select value={advMethod} onChange={e => { setAdvM(e.target.value); setAdvDetails({}) }} style={inp}>
                <MethodOptions />
              </select>
            </label>
          </div>
          {Number(advAmt) > 0 && <MethodFields method={advMethod} details={advDetails} onChange={setAdvDetails} />}
        </div>

        {/* Summary */}
        {items.length > 0 && <div style={{ padding: '0 14px' }}><VatSummary lines={linesTotal} cfg={vatCfg} treatment={pricing?.vatTreatment ?? 'standard'} /></div>}
        {items.length > 0 && (
          <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '10px 14px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ color: '#64748B' }}>Total: <strong style={{ color: DARK }}>AED {fmt(total)}</strong></span>
            <span style={{ color: '#64748B' }}>Balance: <strong style={{ color: '#EF4444' }}>AED {fmt(Math.max(0, total - advance - creditUse))}</strong>{creditUse > 0 && <span style={{ fontSize: 11 }}> (after AED {fmt(creditUse)} deposit)</span>}</span>
          </div>
        )}

        {err && <div style={{ color: '#EF4444', fontSize: 12, marginBottom: 10 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Btn label="Cancel" variant="secondary" onClick={onClose} />
          <Btn label={saving ? 'Creating…' : 'Create Sale'} onClick={save} />
        </div>
      </div>
    </div>
  )
}

// ── Payment Modal ─────────────────────────────────────────────────────────────
function PaymentModal({ sale, onClose, onSaved }: { sale: Sale; onClose: () => void; onSaved: () => void }) {
  const balance = sale.totalAmount - sale.advancePaid
  const [amount, setAmount] = useState(String(Math.max(0, balance).toFixed(2)))
  const [type,   setType]   = useState('balance')
  const [method, setMethod] = useState('cash')
  const [details, setDetails] = useState<Record<string, string>>({})
  const [note,   setNote]   = useState('')
  const [err,    setErr]    = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const amt = parseFloat(amount)
    if (!amt || amt <= 0) return setErr('Enter a valid amount')
    setSaving(true)
    try {
      await api.post(`/walk-in-sales/${sale.id}/payments`, { amount: amt, type, method, methodDetails: cleanDetails(details), note })
      onSaved(); onClose()
    } catch (e) { setErr(errorText(e)) }
    finally { setSaving(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 12, padding: 26, width: 400, fontFamily: FONT }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700, color: DARK }}>Record Payment</h3>
        <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: '#64748B' }}>Order Total</span><span style={{ fontWeight: 600 }}>AED {fmt(Number(sale.totalAmount))}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: '#64748B' }}>Collected</span><span style={{ color: GREEN, fontWeight: 600 }}>AED {fmt(Number(sale.advancePaid))}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E2E8F0', paddingTop: 6, marginTop: 4 }}>
            <span style={{ color: '#64748B' }}>Balance Due</span><span style={{ color: '#EF4444', fontWeight: 700 }}>AED {fmt(Math.max(0, Number(balance)))}</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 14 }}>
          <label>{lbl('Amount (AED)')}
            <input type="number" min={0} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={inp} />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>{lbl('Type')}
              <select value={type} onChange={e => setType(e.target.value)} style={inp}>
                <option value="advance">Advance</option>
                <option value="balance">Balance</option>
                <option value="partial">Partial</option>
              </select>
            </label>
            <label>{lbl('Method')}
              <select value={method} onChange={e => { setMethod(e.target.value); setDetails({}) }} style={inp}>
                <MethodOptions />
              </select>
            </label>
          </div>
          <MethodFields method={method} details={details} onChange={setDetails} />
          <label>{lbl('Note')}<input value={note} onChange={e => setNote(e.target.value)} placeholder="Optional note…" style={inp} /></label>
        </div>
        {err && <div style={{ color: '#EF4444', fontSize: 12, marginBottom: 10 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Btn label="Cancel" variant="secondary" onClick={onClose} />
          <Btn label={saving ? 'Saving…' : 'Record Payment'} onClick={save} />
        </div>
      </div>
    </div>
  )
}

// ── Job Step Panel ────────────────────────────────────────────────────────────
function JobStepPanel({ job, saleId, suppliers, materials, workers, whStock, locked, preConfirm, onUpdated, onWorkerChange }: {
  job: Job; saleId: string; suppliers: Supplier[]; materials: Material[]; workers: Worker[]; whStock: Record<string, number>; locked: boolean; preConfirm: boolean; onUpdated: () => void; onWorkerChange: () => void
}) {
  const [expanded,       setExpanded]    = useState(false)
  const [saving,         setSaving]      = useState(false)
  const [type,           setType]        = useState(job.type)
  const [assignedToId,   setAssigned]    = useState(job.assignedToId ?? '')
  const [supplierId,     setSupplier]    = useState(job.supplierId ?? '')
  const [supplierCost,   setSupCost]     = useState(String(job.supplierCost ?? ''))
  const [supplierStatus, setSupStatus]   = useState(job.supplierStatus ?? '')
  const [stepStatus,     setStepStatus]  = useState(job.status)
  const [addingMat,      setAddingMat]   = useState(false)
  const [matName,        setMatName]     = useState('')
  const [matId,          setMatId]       = useState('')
  const [matQty,         setMatQty]      = useState('1')
  const [matNote,        setMatNote]     = useState('')
  const [matSaving,      setMatSaving]   = useState(false)
  const [matError,       setMatError]    = useState('')
  const [editMatId,      setEditMatId]   = useState('')
  const [editQty,        setEditQty]     = useState('')

  const saveJob = async (patch: Record<string, unknown>) => {
    setSaving(true)
    try {
      await api.patch(`/walk-in-sales/${saleId}/jobs/${job.id}`, patch)
      onUpdated()
    } finally { setSaving(false) }
  }

  const saveMat = async () => {
    if (!matName.trim()) return
    setMatSaving(true); setMatError('')
    try {
      await api.post(`/walk-in-sales/${saleId}/jobs/${job.id}/materials`, { name: matName.trim(), materialId: matId || undefined, quantity: parseFloat(matQty) || 1, note: matNote })
      setMatName(''); setMatId(''); setMatQty('1'); setMatNote(''); setAddingMat(false)
      onUpdated(); onWorkerChange()
    } catch (e) { setMatError(errorText(e, 'Could not add material')) }
    finally { setMatSaving(false) }
  }

  const saveEditQty = async (matRowId: string) => {
    setMatError('')
    try {
      await api.patch(`/walk-in-sales/${saleId}/jobs/${job.id}/materials/${matRowId}`, { quantity: parseFloat(editQty) || 1 })
      setEditMatId(''); setEditQty('')
      onUpdated(); onWorkerChange()
    } catch (e) { setMatError(errorText(e, 'Could not update quantity')) }
  }

  const deleteMat = async (matRowId: string) => {
    await api.delete(`/walk-in-sales/${saleId}/jobs/${job.id}/materials/${matRowId}`)
    onUpdated(); onWorkerChange()
  }

  const handleMaterialSelect = (id: string) => {
    setMatId(id)
    if (id) {
      const m = materials.find(m => m.id === id)
      if (m) setMatName(m.name)
    }
  }

  return (
    <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', marginBottom: 8 }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: '#F8FAFC', cursor: 'pointer' }} onClick={() => setExpanded(p => !p)}>
        <span style={{ fontSize: 16 }}>{expanded ? '▾' : '▸'}</span>
        <span style={{ fontWeight: 600, fontSize: 13, color: DARK, flex: 1 }}>{job.sortOrder + 1}. {job.stepName}</span>
        <StepBadge status={job.status} />
        <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: job.type === 'in_house' ? '#EFF6FF' : '#FDF4FF', color: job.type === 'in_house' ? BLUE : '#7C3AED', fontWeight: 600 }}>
          {job.type === 'in_house' ? 'In-house' : 'Supplier'}
        </span>
        {job.type === 'in_house' && (
          <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 600, background: job.assignedTo ? '#ECFDF5' : '#FEF2F2', color: job.assignedTo ? '#059669' : '#DC2626' }}>
            {job.assignedTo ? job.assignedTo.name : 'Unassigned'}
          </span>
        )}
        {job.type === 'supplier' && job.supplier && (
          <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 600, background: '#FDF4FF', color: '#7C3AED' }}>@ {job.supplier.name}</span>
        )}
        {job.type === 'supplier' && job.supplierCost && (
          <span style={{ fontSize: 11, color: '#64748B' }}>AED {fmt(Number(job.supplierCost))}</span>
        )}
      </div>

      {expanded && (
        <div style={{ padding: '14px 16px', borderTop: '1px solid #F1F5F9' }}>

          {/* Lock notice — only nudge to confirm before the order is confirmed */}
          {locked && preConfirm && (
            <div style={{ background: '#FEF9C3', border: '1px solid #FDE047', borderRadius: 8, padding: '7px 12px', marginBottom: 12, fontSize: 12, color: '#854D0E', display: 'flex', alignItems: 'center', gap: 6 }}>
              🔒 Confirm the order first to start working on jobs.
            </div>
          )}
          {/* Read-only notice for finished / cancelled orders */}
          {locked && !preConfirm && (
            <div style={{ background: '#F1F5F9', border: '1px solid #E2E8F0', borderRadius: 8, padding: '7px 12px', marginBottom: 12, fontSize: 12, color: '#64748B', display: 'flex', alignItems: 'center', gap: 6 }}>
              This order is closed — jobs are read-only.
            </div>
          )}

          {/* Step status + execution type */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
            <label>
              {lbl('Step Status')}
              <select value={stepStatus} onChange={e => { setStepStatus(e.target.value); saveJob({ status: e.target.value }) }} style={{ ...inp, opacity: locked ? 0.5 : 1 }} disabled={locked || saving}>
                {STEP_STATUS_OPTS.map(s => <option key={s} value={s}>{s === 'in_progress' ? 'In Progress' : s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
              </select>
            </label>
            <label>
              {lbl('Execution Type')}
              <select value={type} onChange={e => { setType(e.target.value); saveJob({ type: e.target.value }) }} style={{ ...inp, opacity: locked ? 0.5 : 1 }} disabled={locked || saving}>
                <option value="in_house">In-house</option>
                <option value="supplier">Assign to Supplier</option>
              </select>
            </label>
          </div>

          {/* IN-HOUSE: assigned worker */}
          {type === 'in_house' && (
            <div style={{ marginBottom: 14 }}>
              <label>
                {lbl('Assigned Worker')}
                <select
                  value={assignedToId}
                  onChange={e => { setAssigned(e.target.value); saveJob({ assignedToId: e.target.value }).then(onWorkerChange) }}
                  style={{ ...inp, opacity: locked ? 0.5 : 1 }}
                  disabled={locked || saving}
                >
                  <option value="">— Unassigned —</option>
                  {workers.map(w => (
                    <option key={w.id} value={w.id}>
                      {w.name}{w.jobTitle ? ` (${w.jobTitle})` : ''} — {w.activeJobs} active job{w.activeJobs === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              </label>
              {job.assignedTo && (
                <div style={{ marginTop: 6, fontSize: 12, color: BLUE, fontWeight: 600 }}>
                  Currently handled by {job.assignedTo.name}
                </div>
              )}
            </div>
          )}

          {/* IN-HOUSE: materials */}
          {type === 'in_house' && (
            <div>
              <div style={{ marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: DARK }}>Materials Used</span>
              </div>

              {job.materials.length === 0 && !addingMat && (
                <div style={{ color: '#94A3B8', fontSize: 12, marginBottom: 8 }}>No materials added yet.</div>
              )}

              {job.materials.map(m => (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: '#F8FAFC', borderRadius: 8, marginBottom: 6, fontSize: 12 }}>
                  <span style={{ flex: 1, fontWeight: 600, color: DARK }}>
                    {m.name}
                    {m.materialId ? <span style={{ color: '#94A3B8', fontWeight: 400 }}> · from stock</span> : <span style={{ color: '#94A3B8', fontWeight: 400 }}> · custom</span>}
                  </span>
                  {Number(m.totalCost) > 0 && <span style={{ color: '#7C3AED', fontWeight: 600 }}>AED {fmt(Number(m.totalCost))}</span>}
                  {editMatId === m.id ? (
                    <>
                      <input type="number" min={0.01} step="0.01" value={editQty} onChange={e => setEditQty(e.target.value)} style={{ width: 60, padding: '3px 6px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 12 }} />
                      <button onClick={() => saveEditQty(m.id)} style={{ border: 'none', background: BLUE, color: '#fff', borderRadius: 6, padding: '3px 8px', cursor: 'pointer', fontSize: 11 }}>Save</button>
                      <button onClick={() => { setEditMatId(''); setEditQty('') }} style={{ border: 'none', background: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: 12 }}>✕</button>
                    </>
                  ) : (
                    <>
                      <span style={{ color: '#64748B' }}>×{Number(m.quantity)}</span>
                      <button onClick={() => { setEditMatId(m.id); setEditQty(String(Number(m.quantity))); setMatError('') }} title="Edit quantity" style={{ border: 'none', background: 'none', color: BLUE, cursor: 'pointer', fontSize: 12, padding: '0 2px' }}>✎</button>
                      <button onClick={() => deleteMat(m.id)} style={{ border: 'none', background: 'none', color: '#EF4444', cursor: 'pointer', fontSize: 15, padding: '0 2px' }}>×</button>
                    </>
                  )}
                </div>
              ))}
              {matError && <div style={{ color: '#EF4444', fontSize: 12, marginBottom: 6 }}>{matError}</div>}

              {addingMat ? (
                <div style={{ border: '1px dashed #CBD5E1', borderRadius: 10, padding: 12, marginTop: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                    <label>
                      {lbl('From Catalog (deducts stock)')}
                      <select value={matId} onChange={e => handleMaterialSelect(e.target.value)} style={inp}>
                        <option value="">— or enter custom name —</option>
                        {materials.map(m => {
                          const avail = whStock[m.id] ?? 0
                          return <option key={m.id} value={m.id} disabled={avail <= 0}>{m.name} ({m.unit}) — {avail} in stock{avail <= 0 ? ' (out)' : ''}</option>
                        })}
                      </select>
                    </label>
                    <label>
                      {lbl('Material Name *')}
                      <input value={matName} onChange={e => setMatName(e.target.value)} placeholder="e.g. Vinyl wrap" style={inp} />
                    </label>
                    <label>
                      {lbl('Quantity')}
                      <input type="number" min={0} step="0.01" value={matQty} onChange={e => setMatQty(e.target.value)} style={inp} />
                    </label>
                    <label style={{ gridColumn: '1 / -1' }}>
                      {lbl('Note')}
                      <input value={matNote} onChange={e => setMatNote(e.target.value)} placeholder="Optional note…" style={inp} />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Btn label={matSaving ? 'Adding…' : 'Add Material'} onClick={saveMat} />
                    <Btn label="Cancel" variant="secondary" onClick={() => { setAddingMat(false); setMatName(''); setMatId('') }} />
                  </div>
                </div>
              ) : (
                <button onClick={() => setAddingMat(true)} style={{ fontSize: 12, color: BLUE, border: `1px dashed ${BLUE}`, borderRadius: 8, padding: '5px 14px', background: 'none', cursor: 'pointer', fontFamily: FONT }}>
                  + Add Material
                </button>
              )}
            </div>
          )}

          {/* SUPPLIER: assign + track */}
          {type === 'supplier' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>
                  {lbl('Supplier')}
                  <select value={supplierId} onChange={e => { setSupplier(e.target.value); saveJob({ supplierId: e.target.value }) }} style={inp} disabled={saving}>
                    <option value="">— select supplier —</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label>
                  {lbl('Supplier Cost (AED)')}
                  <input type="number" min={0} step="0.01" value={supplierCost}
                    onChange={e => setSupCost(e.target.value)}
                    onBlur={() => saveJob({ supplierCost: supplierCost })}
                    placeholder="0.00" style={inp} />
                </label>
              </div>
              <label>
                {lbl('Supplier Status')}
                <select value={supplierStatus} onChange={e => { setSupStatus(e.target.value); saveJob({ supplierStatus: e.target.value }) }} style={inp} disabled={saving}>
                  <option value="">— not set —</option>
                  {SUPPLIER_STATUS_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              {supplierStatus && (
                <div style={{ display: 'flex', gap: 6 }}>
                  {SUPPLIER_STATUS_OPTS.map((o, idx) => (
                    <div key={o.value} style={{ flex: 1, textAlign: 'center', padding: '5px 8px', borderRadius: 8, fontSize: 11, fontWeight: 600,
                      background: SUPPLIER_STATUS_OPTS.findIndex(x => x.value === supplierStatus) >= idx ? '#EDE9FE' : '#F1F5F9',
                      color:      SUPPLIER_STATUS_OPTS.findIndex(x => x.value === supplierStatus) >= idx ? '#5B21B6' : '#CBD5E1' }}>
                      {o.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          <div style={{ marginTop: 12 }}>
            <JobNoteEditor saleId={saleId} jobId={job.id} initialNote={job.note ?? ''} onSaved={onUpdated} />
          </div>
        </div>
      )}
    </div>
  )
}

function JobNoteEditor({ saleId, jobId, initialNote, onSaved }: { saleId: string; jobId: string; initialNote: string; onSaved: () => void }) {
  const [note,   setNote]   = useState(initialNote)
  const [saving, setSaving] = useState(false)
  const dirty = note !== initialNote
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
      <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Job note…" rows={2}
        style={{ flex: 1, ...inp, resize: 'vertical', fontSize: 12 }} />
      {dirty && (
        <button onClick={async () => { setSaving(true); await api.patch(`/walk-in-sales/${saleId}/jobs/${jobId}`, { note }); onSaved(); setSaving(false) }}
          style={{ border: 'none', background: BLUE, color: '#fff', borderRadius: 8, padding: '7px 12px', cursor: 'pointer', fontSize: 12, fontFamily: FONT }}>
          {saving ? '…' : 'Save'}
        </button>
      )}
    </div>
  )
}

// ── Edit Sale Modal ───────────────────────────────────────────────────────────
function EditSaleModal({ sale, products, onClose, onSaved }: {
  sale: Sale; products: Product[]; onClose: () => void; onSaved: () => void
}) {
  const [note,    setNote]   = useState(sale.note ?? '')
  const [dueDate, setDue]    = useState(sale.dueDate ? sale.dueDate.slice(0, 10) : '')
  const [items,   setItems]  = useState<{ productId: string; quantity: number; unitPrice: number; customization: string }[]>(
    sale.items.map(i => ({ productId: i.productId, quantity: i.quantity, unitPrice: Number(i.unitPrice), customization: i.customization ?? '' }))
  )
  const [err,    setErr]    = useState('')
  const [saving, setSaving] = useState(false)
  const vatCfg  = useVatConfig()
  const pricing = useCustomerPricing(sale.customer.id)

  const addItem = () => {
    const pid = products.find(p => !items.find(i => i.productId === p.id))?.id ?? products[0]?.id
    if (pid) setItems(prev => [...prev, { productId: pid, quantity: 1, unitPrice: priceFor(pricing, pid), customization: '' }])
  }
  const removeItem = (idx: number) => setItems(p => p.filter((_, i) => i !== idx))
  const setItem = (idx: number, patch: Partial<(typeof items)[number]>) => setItems(p => p.map((it, i) => i !== idx ? it
    : { ...it, ...patch, ...(patch.productId ? { unitPrice: priceFor(pricing, patch.productId) } : {}) }))

  const newLines = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
  const newTotal = applyVat(newLines, vatCfg, pricing?.vatTreatment ?? 'standard').total
  // Already paid more than the new total → the difference goes back to the customer
  const giveBack = Math.max(0, Math.round((Number(sale.advancePaid) - newTotal) * 100) / 100)
  const [refundMethod, setRefundMethod] = useState('cash')

  const save = async () => {
    if (!items.length)                          return setErr('At least one item is required')
    if (items.some(i => i.unitPrice <= 0))      return setErr('Set a price for all items')
    setSaving(true)
    try {
      await api.patch(`/walk-in-sales/${sale.id}`, { note, dueDate, items, ...(giveBack > 0 ? { refundMethod } : {}) })
      onSaved(); onClose()
    } catch (e) { setErr(errorText(e)) }
    finally { setSaving(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
      <div style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 640, fontFamily: FONT, padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: DARK }}>Edit Order — {sale.saleNumber}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 22, cursor: 'pointer', color: '#94A3B8' }}>×</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
          <label style={{ gridColumn: '1 / -1' }}>
            {lbl('Note')}
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Order notes…" style={{ ...inp, resize: 'vertical' }} />
          </label>
          <label>
            {lbl('Due Date')}
            <input type="date" value={dueDate} onChange={e => setDue(e.target.value)} style={inp} />
          </label>
        </div>

        {/* Items */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: DARK }}>Products</span>
            <Btn label="+ Add Product" variant="secondary" onClick={addItem} />
          </div>
          {items.map((it, idx) => (
            <div key={idx} style={{ background: '#F8FAFC', borderRadius: 10, padding: '12px 14px', marginBottom: 8, border: '1px solid #F1F5F9' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 100px', gap: 8, marginBottom: 8 }}>
                <select value={it.productId} onChange={e => setItem(idx, { productId: e.target.value })} style={inp}>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input type="number" min={1} value={it.quantity}
                  onChange={e => setItem(idx, { quantity: Number(e.target.value) })}
                  placeholder="Qty" style={inp} />
                <input type="number" min={0} step="0.01"
                  value={it.unitPrice || ''}
                  onChange={e => setItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })}
                  placeholder="Price AED" style={inp} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input value={it.customization}
                  onChange={e => setItem(idx, { customization: e.target.value })}
                  placeholder="Customization notes…" style={{ ...inp, flex: 1 }} />
                <button onClick={() => removeItem(idx)} style={{ border: 'none', background: '#FEE2E2', color: '#DC2626', borderRadius: 8, padding: '0 12px', cursor: 'pointer', fontSize: 16 }}>×</button>
              </div>
            </div>
          ))}
        </div>

        {/* Total preview */}
        <RateBadge pricing={pricing} />
        <div style={{ padding: '8px 14px 0' }}><VatSummary lines={newLines} cfg={vatCfg} treatment={pricing?.vatTreatment ?? 'standard'} /></div>
        <div style={{ background: '#F8FAFC', borderRadius: 10, padding: '10px 14px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span style={{ color: '#64748B' }}>Previous total: <strong>AED {fmt(Number(sale.totalAmount))}</strong></span>
          <span style={{ color: DARK }}>New total: <strong style={{ color: newTotal !== Number(sale.totalAmount) ? BLUE : DARK }}>AED {fmt(newTotal)}</strong></span>
        </div>

        {giveBack > 0 && (
          <label style={{ display: 'block', background: '#FFFBEB', borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13, color: '#92400E', lineHeight: 1.6 }}>
            The customer already paid AED {fmt(Number(sale.advancePaid))}. Give AED {fmt(giveBack)} back by
            <select value={refundMethod} onChange={e => setRefundMethod(e.target.value)} style={{ ...inp, width: 'auto', marginLeft: 8, padding: '5px 8px' }}>
              <option value="cash">Cash</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option>
            </select>
          </label>
        )}
        {err && <div style={{ color: '#EF4444', fontSize: 12, marginBottom: 10 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Btn label="Cancel" variant="secondary" onClick={onClose} />
          <Btn label={saving ? 'Saving…' : 'Save Changes'} onClick={save} />
        </div>
      </div>
    </div>
  )
}

// ── Sale Detail Drawer ────────────────────────────────────────────────────────
const STATUS_FLOW = ['pending', 'confirmed', 'in_production', 'ready_for_pickup', 'completed']

export function SaleDrawer({ saleId, suppliers, materials, products, warehouses, onClose, onUpdated }: {
  saleId: string; suppliers: Supplier[]; materials: Material[]; products: Product[]; warehouses: Warehouse[]; onClose: () => void; onUpdated: () => void
}) {
  const { can } = useAuth()
  const [sale,       setSale]    = useState<Sale | null>(null)
  const [tab,        setTab]     = useState<'jobs' | 'items' | 'payments'>('jobs')
  const [showPay,    setShowPay] = useState(false)
  const [showEdit,   setEdit]    = useState(false)
  const [advancing,  setAdv]     = useState(false)
  const [workers,    setWorkers] = useState<Worker[]>([])
  const [whStock,    setWhStock] = useState<Record<string, number>>({})
  const [whPick,     setWhPick]  = useState('')
  const [whSaving,   setWhSaving]= useState(false)
  const [whError,    setWhError] = useState('')
  const [credit,     setCredit]  = useState<CreditInfo | null>(null)
  const [invoice,    setInvoice] = useState<{ id: string; invoiceNumber: string; status: string } | null>(null)
  const [movable,    setMovable] = useState(0)
  const [showApply,  setShowApply] = useState(false)
  const [busyExtra,  setBusyExtra] = useState(false)

  const load = useCallback(async () => {
    const s = await api.get<Sale>(`/walk-in-sales/${saleId}`)
    setSale(s)
    // Deposit credit, invoice and (for cancelled orders) money that can be kept as credit
    getCredit(s.customer.id).then(setCredit).catch(() => setCredit(null))
    api.get<{ id: string; invoiceNumber: string; status: string } | null>(`/sales-invoices/for/walk_in/${saleId}`).then(setInvoice).catch(() => setInvoice(null))
    if (s.status === 'cancelled') api.get<{ movable: number }>(`/customer-deposits/from-sale/${saleId}`).then(r => setMovable(r.movable)).catch(() => setMovable(0))
    else setMovable(0)
  }, [saleId])

  // Reload the drawer AND notify the parent list so the outer page stays in sync
  const reloadAll = useCallback(async () => { await load(); onUpdated() }, [load, onUpdated])

  useEffect(() => { load() }, [load])

  // Load workers + stock scoped to the order's handling warehouse
  const whId = sale?.handlingWarehouseId ?? ''
  const refreshWarehouseData = useCallback(() => {
    if (!whId) { setWorkers([]); setWhStock({}); return }
    api.get<{ data: Worker[] }>(`/production/workers?warehouseId=${whId}`).then(r => setWorkers(r.data))
    api.get<{ data: Record<string, number> }>(`/production/warehouse-stock?warehouseId=${whId}`).then(r => setWhStock(r.data))
  }, [whId])
  useEffect(() => { refreshWarehouseData() }, [refreshWarehouseData])

  const setHandlingWarehouse = async (warehouseId: string) => {
    if (!warehouseId) return
    setWhSaving(true); setWhError('')
    try {
      await api.patch(`/walk-in-sales/${saleId}/handling-warehouse`, { warehouseId })
      await reloadAll()
    } catch (e) { setWhError(errorText(e, 'Could not set warehouse')) }
    finally { setWhSaving(false) }
  }

  if (!sale) return (
    <div style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 620, background: '#fff', boxShadow: '-4px 0 24px rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, zIndex: 900 }}>
      <span style={{ color: '#94A3B8' }}>Loading…</span>
    </div>
  )

  const warehouseLocked = sale.jobs.some(j => j.status === 'done') || sale.jobs.some(j => (j.materials ?? []).some(m => m.materialId))
  const warehouseName = warehouses.find(w => w.id === sale.handlingWarehouseId)?.name ?? '—'

  // Gate: must choose a handling warehouse before doing anything
  // Zero-job orders have nothing to handle → skip the warehouse gate entirely.
  if (!sale.handlingWarehouseId && sale.jobs.length > 0) {
    return (
      <>
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 899 }} onClick={onClose} />
        <div style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 620, maxWidth: '100%', background: '#fff', boxShadow: '-4px 0 24px rgba(0,0,0,0.1)', zIndex: 900, fontFamily: FONT, padding: 28, boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: DARK }}>{sale.saleNumber}</h2>
            <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#94A3B8' }}>×</button>
          </div>
          <div style={{ marginTop: 40, textAlign: 'center', maxWidth: 380, marginLeft: 'auto', marginRight: 'auto' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: DARK, marginBottom: 8 }}>Which warehouse is handling this order?</div>
            <div style={{ fontSize: 13, color: '#64748B', marginBottom: 20, lineHeight: 1.6 }}>
              Workers and materials for this order come from the warehouse you choose. You can change it later — but only until work begins.
            </div>
            <select value={whPick} onChange={e => setWhPick(e.target.value)} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 14, fontFamily: FONT, marginBottom: 12 }}>
              <option value="">— Select warehouse —</option>
              {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            {whError && <div style={{ color: '#EF4444', fontSize: 12, marginBottom: 10 }}>{whError}</div>}
            <button onClick={() => setHandlingWarehouse(whPick)} disabled={!whPick || whSaving}
              style={{ width: '100%', padding: '10px', borderRadius: 8, border: 'none', background: whPick ? DARK : '#E2E8F0', color: whPick ? '#fff' : '#94A3B8', fontSize: 14, fontWeight: 700, fontFamily: FONT, cursor: whPick ? 'pointer' : 'not-allowed' }}>
              {whSaving ? 'Setting…' : 'Start Handling'}
            </button>
          </div>
          {/* Items & specifications — visible before handling starts */}
          <div style={{ marginTop: 28, textAlign: 'left' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: DARK, marginBottom: 8 }}>Items &amp; specifications</div>
            {sale.items.map(item => (
              <div key={item.id} style={{ border: '1px solid #E2E8F0', borderRadius: 9, padding: 11, marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <strong>{item.productName} × {item.quantity}</strong>
                  <strong>AED {fmt(Number(item.total))}</strong>
                </div>
                {item.fieldValues?.filter(f => f.displayValue).map(f => (
                  <div key={f.id} style={{ fontSize: 12, marginTop: 4 }}>
                    <span style={{ color: '#64748B' }}>{f.fieldLabel}:</span> {f.displayValue}
                    {Number(f.priceModifier) !== 0 && <span style={{ color: '#1D4ED8' }}> (+{fmt(Number(f.priceModifier))})</span>}
                  </div>
                ))}
                {item.customization && <div style={{ fontSize: 12, marginTop: 4, color: '#64748B' }}>Notes: {item.customization}</div>}
              </div>
            ))}
          </div>
        </div>
      </>
    )
  }

  const balance   = Number(sale.totalAmount) - Number(sale.advancePaid)
  const jobCosts  = sale.jobs.reduce((s, j) => s + Number(j.supplierCost ?? 0), 0)
  const totalJobs      = sale.jobs.length
  const hasJobs        = totalJobs > 0
  const doneJobs       = sale.jobs.filter(j => j.status === 'done').length
  const isFullyPaid    = Number(sale.advancePaid) >= Number(sale.totalAmount)

  // No-job orders (e.g. simple over-the-counter items) have no production stage —
  // staff advance them straight to Ready for Pickup by hand.
  let nextStatus       = STATUS_FLOW[STATUS_FLOW.indexOf(sale.status) + 1]
  if (!hasJobs && sale.status === 'confirmed') nextStatus = 'ready_for_pickup'

  // Ready-for-pickup requires every job (all products) to be done
  const jobsIncomplete = nextStatus === 'ready_for_pickup' && hasJobs && doneJobs < totalJobs

  // Production transitions are automatic ONLY when there are jobs to drive them.
  const autoStatus      = hasJobs && (nextStatus === 'in_production' || nextStatus === 'ready_for_pickup')
  const autoReason      = nextStatus === 'in_production'
    ? 'Starts automatically when a worker begins a job'
    : `Happens automatically when all jobs are done (${doneJobs}/${totalJobs} done)`

  const paymentBlocked  = nextStatus === 'completed' && !isFullyPaid
  const blocked         = paymentBlocked || jobsIncomplete || autoStatus
  const blockReason     = autoStatus
    ? autoReason
    : paymentBlocked ? 'Collect full payment before completing' : undefined

  const advanceStatus = async () => {
    if (!nextStatus || blocked) return
    setAdv(true)
    try {
      await api.patch(`/walk-in-sales/${saleId}/status`, { status: nextStatus })
      await load(); onUpdated()
    } catch (e) { alert(errorText(e)) }
    setAdv(false)
  }
  const cancelSale = async () => {
    if (!confirm('Cancel this order?')) return
    try { await api.patch(`/walk-in-sales/${saleId}/status`, { status: 'cancelled' }) } catch (e) { alert(errorText(e)) }
    await load(); onUpdated()
  }
  const issueInvoice = async () => {
    setBusyExtra(true)
    try { await api.post('/sales-invoices/issue', { source: 'walk_in', sourceId: saleId }); await load() }
    catch (e) { alert(errorText(e)) }
    finally { setBusyExtra(false) }
  }
  const keepAsCredit = async () => {
    if (!confirm(`Keep AED ${fmt(movable)} collected on this cancelled order as ${sale.customer.name}'s credit?\nIt can then be applied to their next order.`)) return
    setBusyExtra(true)
    try { await api.post(`/customer-deposits/from-sale/${saleId}`, {}); await load(); onUpdated() }
    catch (e) { alert(errorText(e)) }
    finally { setBusyExtra(false) }
  }
  const canInvoice = ['confirmed', 'in_production', 'ready_for_pickup', 'completed'].includes(sale.status)
  const canApply   = !!credit && credit.available > 0 && balance > 0 && !['completed', 'cancelled'].includes(sale.status)

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 899 }} onClick={onClose} />
      <div style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 660, background: '#fff', boxShadow: '-4px 0 32px rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column', zIndex: 900, fontFamily: FONT }}>

        {/* Header */}
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: DARK, marginBottom: 4 }}>{sale.saleNumber}</div>
            <div style={{ fontSize: 13, color: '#64748B' }}>
              {sale.customer.name}
              {sale.customer.phone && <> · {sale.customer.phone}</>}
              {sale.customer.company && <> · {sale.customer.company}</>}
            </div>
            {sale.processedBy && <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 2 }}>Created by {sale.processedBy.name}</div>}
            <div style={{ marginTop: 6 }}><StatusPill status={sale.status} /></div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {(() => {
              // Fraud control: order value is locked once confirmed — unless you have the right.
              const editable = ['pending', 'draft', 'quote'].includes(sale.status) || can('feature.edit_confirmed')
              return (
                <button onClick={() => editable && setEdit(true)} disabled={!editable}
                  title={editable ? undefined : 'Locked after confirmation — only the owner can change a confirmed order'}
                  style={{ border: '1px solid #E2E8F0', background: editable ? '#F8FAFC' : '#F1F5F9', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: editable ? 'pointer' : 'not-allowed', color: editable ? '#64748B' : '#CBD5E1', display: 'flex', alignItems: 'center', gap: 5 }}>
                  {editable ? 'Edit Order' : '🔒 Edit Order'}
                </button>
              )
            })()}
            <button onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 24, cursor: 'pointer', color: '#94A3B8' }}>×</button>
          </div>
        </div>

        {/* Financial summary */}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${can('feature.view_costs') ? 4 : 3}, 1fr)`, gap: 0, borderBottom: '1px solid #F1F5F9' }}>
          {[
            { label: 'Order Total', value: `AED ${fmt(Number(sale.totalAmount))}`, color: DARK },
            { label: 'Collected',   value: `AED ${fmt(Number(sale.advancePaid))}`, color: GREEN },
            { label: 'Balance Due', value: `AED ${fmt(Math.max(0, balance))}`, color: balance > 0 ? '#EF4444' : GREEN },
            ...(can('feature.view_costs') ? [{ label: 'Job Costs', value: `AED ${fmt(jobCosts)}`, color: '#7C3AED' }] : []),
          ].map(c => (
            <div key={c.label} style={{ padding: '12px 16px', textAlign: 'center', borderRight: '1px solid #F1F5F9' }}>
              <div style={{ fontSize: 10, color: '#94A3B8', fontWeight: 600, marginBottom: 2 }}>{c.label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: c.color }}>{c.value}</div>
            </div>
          ))}
        </div>

        {/* Handling warehouse bar */}
        <div style={{ padding: '8px 20px', borderBottom: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', gap: 10, background: '#F8FAFC' }}>
          <span style={{ fontSize: 12, color: '#64748B', fontWeight: 600 }}>Handling from:</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: DARK }}>{warehouseName}</span>
          {warehouseLocked ? (
            <span style={{ fontSize: 11, color: '#94A3B8', marginLeft: 'auto' }}>🔒 Locked — work has begun</span>
          ) : (
            <select value={sale.handlingWarehouseId ?? ''} onChange={e => setHandlingWarehouse(e.target.value)} disabled={whSaving}
              style={{ marginLeft: 'auto', padding: '5px 10px', borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12, fontFamily: FONT }}>
              {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          )}
        </div>

        {/* Items & specifications */}
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #F1F5F9' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: DARK, marginBottom: 8 }}>Items &amp; specifications</div>
          {sale.items.map(item => (
            <div key={item.id} style={{ border: '1px solid #E2E8F0', borderRadius: 9, padding: 11, marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <strong>{item.productName} × {item.quantity}</strong>
                <strong>AED {fmt(Number(item.total))}</strong>
              </div>
              <div style={{ color: '#94A3B8', fontSize: 11 }}>AED {fmt(Number(item.unitPrice))} each</div>
              {item.fieldValues?.filter(f => f.displayValue).map(f => (
                <div key={f.id} style={{ fontSize: 12, marginTop: 4 }}>
                  <span style={{ color: '#64748B' }}>{f.fieldLabel}:</span> {f.displayValue}
                  {Number(f.priceModifier) !== 0 && <span style={{ color: '#1D4ED8' }}> (+{fmt(Number(f.priceModifier))})</span>}
                </div>
              ))}
              {item.customization && <div style={{ fontSize: 12, marginTop: 4, color: '#64748B' }}>Notes: {item.customization}</div>}
            </div>
          ))}
        </div>

        {/* Deposit credit · tax invoice · cancelled-order credit */}
        {(canApply || invoice || canInvoice || (movable > 0 && can('feature.refunds'))) && (
          <div style={{ padding: '8px 20px', borderBottom: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
            {canApply && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#5B21B6' }}>
                Credit: <b>AED {fmt(credit!.available)}</b>
                <button onClick={() => setShowApply(true)} style={{ border: '1px solid #DDD6FE', background: '#F5F3FF', color: '#5B21B6', borderRadius: 8, padding: '4px 12px', fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }}>Apply deposit</button>
              </span>
            )}
            {movable > 0 && can('feature.refunds') && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#92400E' }}>
                AED {fmt(movable)} was collected on this cancelled order
                <button disabled={busyExtra} onClick={keepAsCredit} style={{ border: '1px solid #FDE68A', background: '#FFFBEB', color: '#92400E', borderRadius: 8, padding: '4px 12px', fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }}>Keep as customer credit</button>
              </span>
            )}
            <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
              {invoice ? (
                <>
                  <span style={{ color: '#64748B' }}>Tax invoice <b style={{ color: DARK }}>{invoice.invoiceNumber}</b>{invoice.status === 'cancelled' ? ' (cancelled)' : ''}</span>
                  <button onClick={() => printInvoiceById(invoice.id)} style={{ border: '1px solid #E2E8F0', background: '#fff', borderRadius: 8, padding: '4px 12px', fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }}>Print</button>
                  <DocButtons path={`/sales-invoices/${invoice.id}`} filename={invoice.invoiceNumber} email={sale.customer.email} einvoice />
                </>
              ) : canInvoice && (
                <button disabled={busyExtra} onClick={issueInvoice} title="Issued automatically when the order is completed — issue now if the customer needs it earlier"
                  style={{ border: '1px solid #BFDBFE', background: '#EFF6FF', color: '#1D4ED8', borderRadius: 8, padding: '4px 12px', fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }}>Issue invoice</button>
              )}
            </span>
          </div>
        )}

        {/* Status actions */}
        {sale.status !== 'completed' && sale.status !== 'cancelled' && (
          <div style={{ borderBottom: '1px solid #F1F5F9' }}>
            <div style={{ padding: '10px 20px', display: 'flex', gap: 8, alignItems: 'center' }}>
              {nextStatus && (
                <button
                  onClick={advanceStatus}
                  disabled={advancing || blocked}
                  title={blockReason}
                  style={{ background: blocked ? '#E2E8F0' : BLUE, color: blocked ? '#94A3B8' : '#fff', border: 'none', borderRadius: 8, padding: '7px 18px', fontSize: 12, fontWeight: 700, fontFamily: FONT, cursor: blocked ? 'not-allowed' : 'pointer' }}>
                  {advancing ? 'Updating…' : `→ ${STATUS_LABELS[nextStatus]}${autoStatus ? ' (auto)' : ''}`}
                </button>
              )}
              <button onClick={() => setShowPay(true)} disabled={isFullyPaid}
                title={isFullyPaid ? 'Order is fully paid' : undefined}
                style={{ background: isFullyPaid ? '#E2E8F0' : GREEN, color: isFullyPaid ? '#94A3B8' : '#fff', border: 'none', borderRadius: 8, padding: '7px 18px', fontSize: 12, fontWeight: 700, fontFamily: FONT, cursor: isFullyPaid ? 'not-allowed' : 'pointer' }}>
                {isFullyPaid ? '✓ Fully Paid' : '+ Record Payment'}
              </button>
              <button onClick={cancelSale}
                style={{ marginLeft: 'auto', background: 'none', color: '#EF4444', border: '1px solid #FCA5A5', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontFamily: FONT, cursor: 'pointer' }}>
                Cancel Order
              </button>
            </div>
            {autoStatus && (
              <div style={{ padding: '0 20px 8px', fontSize: 11, color: '#64748B' }}>
                {autoReason}.
              </div>
            )}
            {paymentBlocked && (
              <div style={{ padding: '0 20px 8px', fontSize: 11, color: '#EF4444' }}>
                Balance due: AED {fmt(balance)} — collect full payment to complete the order.
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #F1F5F9' }}>
          {([['jobs', `Jobs (${sale.jobs.length})`], ['items', `Items (${sale.items.length})`], ['payments', `Payments (${sale.payments.length})`]] as const).map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              style={{ flex: 1, padding: '10px 0', border: 'none', background: 'none', fontSize: 13, fontWeight: tab === key ? 700 : 500, color: tab === key ? BLUE : '#64748B', borderBottom: `2px solid ${tab === key ? BLUE : 'transparent'}`, cursor: 'pointer', fontFamily: FONT }}>
              {label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>

          {tab === 'jobs' && (() => {
            if (sale.jobs.length === 0) return (
              <div style={{ color: '#94A3B8', fontSize: 13, textAlign: 'center', padding: '40px 0' }}>No job steps for this order. Add job steps to the products first.</div>
            )
            const editable  = ['confirmed', 'in_production', 'ready_for_pickup'].includes(sale.status)
            const locked    = !editable
            // Only nudge to confirm when the order genuinely hasn't been confirmed yet
            const preConfirm = ['pending', 'draft', 'quote'].includes(sale.status)

            // Group jobs by productName / itemId
            const groups = new Map<string, { productName: string; jobs: Job[] }>()
            for (const job of sale.jobs) {
              const key = job.itemId ?? 'general'
              const label = job.productName ?? 'General'
              if (!groups.has(key)) groups.set(key, { productName: label, jobs: [] })
              groups.get(key)!.jobs.push(job)
            }

            // Progress indicator: active job(s) currently in_progress
            const activeJobs = sale.jobs.filter(j => j.status === 'in_progress')
            const pendingJobs = sale.jobs.filter(j => j.status === 'pending')
            const doneJobs = sale.jobs.filter(j => j.status === 'done')
            const total = sale.jobs.length

            let progressLine: string
            if (sale.status === 'pending') progressLine = 'Confirm the order to begin production.'
            else if (activeJobs.length > 0) {
              const names = [...new Set(activeJobs.map(j => `${j.productName ? j.productName + ' → ' : ''}${j.stepName}`))]
              progressLine = `Currently working on: ${names.join(', ')}`
            } else if (doneJobs.length === total) progressLine = '✓ All steps completed — ready for pickup.'
            else if (pendingJobs.length === total) progressLine = 'No steps started yet.'
            else progressLine = `${doneJobs.length} of ${total} steps done.`

            return (
              <div>
                {/* Progress line */}
                <div style={{ background: sale.status === 'pending' ? '#FEF9C3' : activeJobs.length ? '#EFF6FF' : doneJobs.length === total ? '#D1FAE5' : '#F8FAFC',
                  border: `1px solid ${sale.status === 'pending' ? '#FDE047' : activeJobs.length ? '#BFDBFE' : doneJobs.length === total ? '#6EE7B7' : '#E2E8F0'}`,
                  borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 12,
                  color: sale.status === 'pending' ? '#854D0E' : activeJobs.length ? '#1E40AF' : doneJobs.length === total ? '#065F46' : '#64748B',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{progressLine}</span>
                  <span style={{ fontWeight: 700 }}>{doneJobs.length}/{total} done</span>
                </div>

                {/* Per-product job groups */}
                {[...groups.entries()].map(([key, group]) => {
                  const grpDone = group.jobs.filter(j => j.status === 'done').length
                  const grpActive = group.jobs.find(j => j.status === 'in_progress')
                  return (
                    <div key={key} style={{ marginBottom: 16 }}>
                      {groups.size > 1 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: DARK }}>{group.productName}</span>
                          <span style={{ fontSize: 11, color: '#94A3B8' }}>{grpDone}/{group.jobs.length} steps done</span>
                          {grpActive && <span style={{ fontSize: 11, color: BLUE, fontWeight: 600 }}>↪ {grpActive.stepName}</span>}
                        </div>
                      )}
                      {group.jobs.map(job => (
                        <JobStepPanel key={job.id} job={job} saleId={sale.id} suppliers={suppliers} materials={materials} workers={workers} whStock={whStock} locked={locked} preConfirm={preConfirm} onUpdated={reloadAll} onWorkerChange={refreshWarehouseData} />
                      ))}
                    </div>
                  )
                })}
              </div>
            )
          })()}

          {tab === 'items' && (
            <div>
              {sale.items.map(item => (
                <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '10px 14px', background: '#F8FAFC', borderRadius: 10, marginBottom: 8, border: '1px solid #F1F5F9' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: DARK }}>{item.productName}</div>
                    {item.customization && <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{item.customization}</div>}
                    <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 2 }}>Qty: {item.quantity} × AED {fmt(Number(item.unitPrice))}</div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: DARK }}>AED {fmt(Number(item.total))}</div>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 14px', fontWeight: 700, color: DARK, fontSize: 14, borderTop: '1px solid #F1F5F9', marginTop: 8 }}>
                Total: AED {fmt(Number(sale.totalAmount))}
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div>
              {sale.payments.length === 0 && <div style={{ color: '#94A3B8', fontSize: 13, textAlign: 'center', padding: '24px 0' }}>No payments recorded yet.</div>}
              {sale.payments.map(p => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#F8FAFC', borderRadius: 10, marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: DARK, textTransform: 'capitalize' }}>{p.type} · {methodLabel(p.method)}</div>
                    {p.methodDetails && Object.keys(p.methodDetails).length > 0 && <div style={{ fontSize: 11, color: '#64748B' }}>{Object.entries(p.methodDetails).map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())}: ${v}`).join(' · ')}</div>}
                    {p.note && <div style={{ fontSize: 11, color: '#64748B' }}>{p.note}</div>}
                    <div style={{ fontSize: 11, color: '#94A3B8' }}>{new Date(p.paidAt).toLocaleDateString()}{p.recordedBy ? ` · by ${p.recordedBy.name}` : ''}</div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: GREEN }}>AED {fmt(Number(p.amount))}</div>
                </div>
              ))}
              <div style={{ padding: '10px 14px', borderTop: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 4 }}>
                <span style={{ color: '#64748B' }}>Collected</span>
                <span style={{ fontWeight: 700, color: GREEN }}>AED {fmt(Number(sale.advancePaid))}</span>
              </div>
              {balance > 0 && (
                <div style={{ padding: '4px 14px', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: '#64748B' }}>Balance Due</span>
                  <span style={{ fontWeight: 700, color: '#EF4444' }}>AED {fmt(Number(balance))}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showPay  && <PaymentModal  sale={sale} onClose={() => setShowPay(false)}  onSaved={() => { load(); onUpdated() }} />}
      {showApply && credit && <ApplyDepositModal sale={sale} credit={credit} onClose={() => setShowApply(false)} onSaved={() => { load(); onUpdated() }} />}
      {showEdit && <EditSaleModal sale={sale} products={products} onClose={() => setEdit(false)} onSaved={() => { load(); onUpdated() }} />}
    </>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export function WalkInSalesPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const [sales,     setSales]    = useState<SaleRow[]>([])
  const [customers, setCustomers]= useState<Customer[]>([])
  const [products,  setProducts] = useState<Product[]>([])
  const [loading,   setLoading]  = useState(true)
  const [total,     setTotal]    = useState(0)
  const [page,      setPage]     = useState(1)
  const PAGE_SIZE = 30

  // Filters
  const [search,    setSearch]   = useState('')
  const [status,    setStatus]   = useState('')
  const [dateFrom,  setFrom]     = useState('')
  const [dateTo,    setTo]       = useState('')
  const [custFilter,setCustF]    = useState('')

  const [showNew,  setNew]       = useState(false)
  const [showDeposit, setShowDeposit] = useState(false)
  const [editSale, setEditSale]  = useState<Sale | null>(null)
  const openHandling = (id: string) => navigate(`/admin/order-handling?order=${id}`)
  const openSummary  = (id: string) => navigate(`/admin/order-summary?order=${id}`)
  const isPast = (status: string) => ['completed', 'cancelled'].includes(status)
  const isDraftLike = (status: string) => ['pending', 'draft', 'quote'].includes(status)
  // Route a row/Open click by the order's stage
  const openRow = (s: SaleRow) => { if (isPast(s.status)) openSummary(s.id); else if (!isDraftLike(s.status)) openHandling(s.id) }
  const canEditDraft = can('walk-in-customers') || can('walk-in-sales')
  const openEdit = async (id: string) => { const full = await api.get<Sale>(`/walk-in-sales/${id}`); setEditSale(full) }

  const load = useCallback(async (pg = page) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ pageSize: String(PAGE_SIZE), page: String(pg) })
      if (search)    params.set('search',     search)
      if (status)    params.set('status',     status)
      if (dateFrom)  params.set('dateFrom',   dateFrom)
      if (dateTo)    params.set('dateTo',     dateTo)
      if (custFilter)params.set('customerId', custFilter)
      const r = await api.get<{ data: SaleRow[]; meta: { total: number; totalPages: number } }>(`/walk-in-sales?${params}`)
      setSales(r.data); setTotal(r.meta.total)
    } finally { setLoading(false) }
  }, [page, search, status, dateFrom, dateTo, custFilter])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    api.get<{ data: Customer[] }>('/walk-in-customers?pageSize=500').then(r => setCustomers(r.data))
    api.get<{ data: Product[]  }>('/products?pageSize=500&isActive=true').then(r => setProducts(r.data))
  }, [])

  const clearFilters = () => { setSearch(''); setStatus(''); setFrom(''); setTo(''); setCustF(''); setPage(1) }

  const [confirming, setConfirming] = useState<string | null>(null)
  const confirmOrder = async (id: string) => {
    setConfirming(id)
    try { await api.patch(`/walk-in-sales/${id}/status`, { status: 'confirmed' }); await load() }
    catch (e) { alert(errorText(e, 'Could not confirm')) }
    finally { setConfirming(null) }
  }

  // KPIs
  const totalRevenue  = sales.reduce((s, r) => s + Number(r.totalAmount), 0)
  const totalCollected= sales.reduce((s, r) => s + Number(r.advancePaid), 0)
  const inProduction  = sales.filter(r => r.status === 'in_production').length
  const balanceDue    = sales.reduce((s, r) => s + Math.max(0, Number(r.totalAmount) - Number(r.advancePaid)), 0)

  return (
    <AdminLayout
      title="Walk-in Sales"
      actions={<div style={{ display: 'flex', gap: 8 }}><Btn label="+ Record Deposit" variant="secondary" onClick={() => setShowDeposit(true)} /><Btn label="+ New Sale" onClick={() => setNew(true)} /></div>}
    >
      <StatGrid>
        <StatCard label="Sales (this view)"  value={String(total)}                 sub="Matching filters" />
        <StatCard label="Revenue"            value={`AED ${fmt(totalRevenue)}`}    sub="Order totals"     color={BLUE} />
        <StatCard label="Collected"          value={`AED ${fmt(totalCollected)}`}  sub="Payments received" color={GREEN} />
        <StatCard label="Balance Due"        value={`AED ${fmt(balanceDue)}`}      sub="Pending collection" color={balanceDue > 0 ? '#EF4444' : GREEN} />
        <StatCard label="In Production"      value={String(inProduction)}          sub="Active jobs"      color="#7C3AED" />
      </StatGrid>

      {/* Filter bar */}
      <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: '14px 18px', marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ flex: '2 1 220px' }}>
          {lbl('Search')}
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Sale # or customer name / phone…" style={inp} />
        </div>
        <div style={{ flex: '1 1 160px' }}>
          {lbl('Customer')}
          <select value={custFilter} onChange={e => { setCustF(e.target.value); setPage(1) }} style={inp}>
            <option value="">All customers</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 140px' }}>
          {lbl('Status')}
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }} style={inp}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 130px' }}>
          {lbl('From')}
          <input type="date" value={dateFrom} onChange={e => { setFrom(e.target.value); setPage(1) }} style={inp} />
        </div>
        <div style={{ flex: '1 1 130px' }}>
          {lbl('To')}
          <input type="date" value={dateTo} onChange={e => { setTo(e.target.value); setPage(1) }} style={inp} />
        </div>
        {(search || status || dateFrom || dateTo || custFilter) && (
          <button onClick={clearFilters} style={{ border: '1px solid #E2E8F0', background: '#F8FAFC', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontFamily: FONT, cursor: 'pointer', color: '#64748B', alignSelf: 'flex-end' }}>
            Clear
          </button>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#94A3B8', fontFamily: FONT }}>Loading…</div>
      ) : sales.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#94A3B8', fontFamily: FONT }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🛍️</div>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>No sales found</div>
          <Btn label="+ New Sale" onClick={() => setNew(true)} />
        </div>
      ) : (
        <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: FONT, fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                {['Sale #', 'Customer', 'Items / Jobs', 'Total', 'Collected', 'Balance', 'Status', 'Date', ''].map(h => (
                  <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#94A3B8', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sales.map(s => {
                const balance = Number(s.totalAmount) - Number(s.advancePaid)
                return (
                  <tr key={s.id} style={{ borderBottom: '1px solid #F1F5F9', cursor: isDraftLike(s.status) ? 'default' : 'pointer' }} onClick={() => { if (!isDraftLike(s.status)) openRow(s) }}>
                    <td style={{ padding: '10px 14px', fontWeight: 700, color: BLUE }}>{s.saleNumber}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ fontWeight: 600, color: DARK }}>{s.customer.name}</div>
                      {s.customer.phone && <div style={{ fontSize: 11, color: '#94A3B8' }}>{s.customer.phone}</div>}
                    </td>
                    <td style={{ padding: '10px 14px', color: '#64748B' }}>{s._count.items} items · {s._count.jobs} jobs</td>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>AED {fmt(Number(s.totalAmount))}</td>
                    <td style={{ padding: '10px 14px', color: GREEN, fontWeight: 600 }}>AED {fmt(Number(s.advancePaid))}</td>
                    <td style={{ padding: '10px 14px', fontWeight: 600, color: balance > 0 ? '#EF4444' : GREEN }}>AED {fmt(Math.max(0, balance))}</td>
                    <td style={{ padding: '10px 14px' }}><StatusPill status={s.status} /></td>
                    <td style={{ padding: '10px 14px', color: '#94A3B8', fontSize: 12 }}>{new Date(s.createdAt).toLocaleDateString()}</td>
                    <td style={{ padding: '10px 14px' }}>
                      {isDraftLike(s.status) ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          {canEditDraft && <Btn label="Edit" variant="secondary" onClick={e => { e.stopPropagation(); openEdit(s.id) }} />}
                          {can('feature.confirm_orders')
                            ? <Btn label={confirming === s.id ? 'Confirming…' : 'Confirm'} onClick={e => { e.stopPropagation(); confirmOrder(s.id) }} />
                            : <span title="You don't have permission to confirm orders" style={{ fontSize: 12, color: '#CBD5E1', fontFamily: FONT, alignSelf: 'center' }}>🔒 Confirm</span>}
                        </div>
                      ) : (
                        <Btn label={isPast(s.status) ? 'Summary' : 'Open'} variant="secondary" onClick={e => { e.stopPropagation(); openRow(s) }} />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {/* Pagination */}
          {total > PAGE_SIZE && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderTop: '1px solid #F1F5F9', fontSize: 13, color: '#64748B' }}>
              <span>Showing {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} of {total}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <Btn label="← Prev" variant="secondary" onClick={() => setPage(p => Math.max(1, p - 1))} />
                <Btn label="Next →" variant="secondary" onClick={() => setPage(p => Math.min(Math.ceil(total / PAGE_SIZE), p + 1))} />
              </div>
            </div>
          )}
        </div>
      )}

      {showDeposit && <RecordDepositModal onClose={() => setShowDeposit(false)} onSaved={() => api.get<{ data: Customer[] }>('/walk-in-customers?pageSize=500').then(r => setCustomers(r.data))} />}
      {showNew && (
        <NewSaleModal customers={customers} products={products} onClose={() => setNew(false)} onSaved={() => { setNew(false); load() }} />
      )}

      {editSale && (
        <EditSaleModal sale={editSale} products={products} onClose={() => setEditSale(null)} onSaved={() => { setEditSale(null); load() }} />
      )}
    </AdminLayout>
  )
}
