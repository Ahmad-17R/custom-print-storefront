import { useEffect, useState } from 'react'
import { AdminLayout } from '../components/AdminLayout'
import { api, errorText } from '../../lib/api'

const FONT = "'Poppins', system-ui, sans-serif"
const DARK = '#0F172A'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 24, marginBottom: 20 }}>
      <h3 style={{ margin: '0 0 20px', fontSize: 14, fontWeight: 700, color: DARK, fontFamily: FONT }}>{title}</h3>
      {children}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%', maxWidth: 440, padding: '8px 10px', border: '1px solid #E2E8F0',
  borderRadius: 8, fontSize: 13, fontFamily: FONT, boxSizing: 'border-box', outline: 'none',
}
const labelStyle: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 4, fontFamily: FONT,
}

interface Settings {
  company: { name: string; registrationNo: string }
  settings: Record<string, string>
}

export function SettingsPage() {
  const [form, setForm]     = useState<Settings>({ company: { name: '', registrationNo: '' }, settings: {} })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved]   = useState(false)
  const [error, setError]   = useState('')

  useEffect(() => {
    api.get<Settings>('/settings').then(data => {
      setForm({
        company: { name: data.company?.name ?? '', registrationNo: data.company?.registrationNo ?? '' },
        settings: data.settings ?? {},
      })
    }).finally(() => setLoading(false))
  }, [])

  const setSetting = (key: string, value: string) =>
    setForm(f => ({ ...f, settings: { ...f.settings, [key]: value } }))

  const setCompany = (key: keyof Settings['company'], value: string) =>
    setForm(f => ({ ...f, company: { ...f.company, [key]: value } }))

  const save = async () => {
    setSaving(true); setError('')
    try {
      await api.patch('/settings', form)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) { setError(errorText(e, 'Failed to save settings')) }
    finally { setSaving(false) }
  }

  const s = form.settings
  const consultDays = (s.consultationDays || '1,2,3,4,5').split(',').filter(d => /^[0-6]$/.test(d))

  if (loading) return (
    <AdminLayout title="Settings" actions={<></>}>
      <div style={{ padding: 60, textAlign: 'center', color: '#94A3B8', fontFamily: FONT }}>Loading…</div>
    </AdminLayout>
  )

  return (
    <AdminLayout title="Company Settings" actions={
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {error && <span style={{ color: '#EF4444', fontSize: 13, fontFamily: FONT }}>{error}</span>}
        <button onClick={save} disabled={saving} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: saved ? '#10B981' : DARK, color: '#fff', fontSize: 13, fontFamily: FONT, fontWeight: 600, cursor: 'pointer' }}>
          {saving ? 'Saving…' : saved ? '✓ Saved' : 'Save Changes'}
        </button>
      </div>
    }>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
        <div>
          <Section title="Company Info">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Company Name</span>
              <input style={inputStyle} value={form.company.name} onChange={e => setCompany('name', e.target.value)} placeholder="e.g. MyPrintingWorld LLC" />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Trade License No.</span>
              <input style={inputStyle} value={form.company.registrationNo} onChange={e => setCompany('registrationNo', e.target.value)} placeholder="e.g. CN-1234567" />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>TRN — Tax Registration Number</span>
              <input style={inputStyle} maxLength={15} value={s.trn ?? s.vatNumber ?? ''} onChange={e => setForm(f => ({ ...f, settings: { ...f.settings, trn: e.target.value, vatNumber: e.target.value } }))} placeholder="15 characters, e.g. 100284765300003" />
              <span style={{ fontSize: 11, color: '#94A3B8', display: 'block', marginTop: 4 }}>Our VAT registration number (15 characters). Printed on invoices &amp; account statements.</span>
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Corporate Tax Number</span>
              <input style={inputStyle} value={s.corporateTaxNumber ?? ''} onChange={e => setSetting('corporateTaxNumber', e.target.value)} placeholder="e.g. CT1234567890" />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Address</span>
              <textarea style={{ ...inputStyle, minHeight: 64, resize: 'vertical' }} value={s.address ?? ''} onChange={e => setSetting('address', e.target.value)} placeholder="Unit 14, Al Quoz Industrial Area 2, Dubai, UAE" />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Phone</span>
              <input style={inputStyle} value={s.phone ?? ''} onChange={e => setSetting('phone', e.target.value)} placeholder="+971 4 XXX XXXX" />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Support Email</span>
              <input type="email" style={inputStyle} value={s.supportEmail ?? ''} onChange={e => setSetting('supportEmail', e.target.value)} placeholder="support@myprintingworld.ae" />
            </label>
            <label style={{ display: 'block', marginBottom: 0 }}>
              <span style={labelStyle}>Website</span>
              <input style={inputStyle} value={s.website ?? ''} onChange={e => setSetting('website', e.target.value)} placeholder="https://myprintingworld.ae" />
            </label>
          </Section>

          <Section title="Finance">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Default Currency</span>
              <select style={inputStyle} value={s.currency ?? 'AED'} onChange={e => setSetting('currency', e.target.value)}>
                {['AED', 'USD', 'EUR', 'GBP'].map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>VAT</span>
              <a href="/admin/tax-rates" style={{ display: 'block', ...inputStyle, color: '#1D4ED8', textDecoration: 'none', background: '#F8FAFC' }}>VAT on/off, inclusive / exclusive prices and the rate → Finance › Tax Rates</a>
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Fiscal Year Start</span>
              <select style={inputStyle} value={s.fiscalYearStart ?? 'January'} onChange={e => setSetting('fiscalYearStart', e.target.value)}>
                {['January', 'April', 'July', 'October'].map(m => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Payment Terms (days)</span>
              <input type="number" style={inputStyle} value={s.paymentTerms ?? '30'} onChange={e => setSetting('paymentTerms', e.target.value)} />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Invoices Issued By (legal name)</span>
              <input style={inputStyle} value={s.invoiceIssuerName ?? 'AL Waqar'} onChange={e => setSetting('invoiceIssuerName', e.target.value)} placeholder="AL Waqar" />
              <span style={{ fontSize: 11, color: '#94A3B8' }}>Printed on every online, walk-in and POS invoice with the VAT / TRN number above.</span>
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Invoice Prefix</span>
              <input style={inputStyle} value={s.invoicePrefix ?? 'INV-'} onChange={e => setSetting('invoicePrefix', e.target.value)} />
            </label>
            <label style={{ display: 'block', marginBottom: 0 }}>
              <span style={labelStyle}>Quotation Prefix</span>
              <input style={inputStyle} value={s.quotationPrefix ?? 'QUO-'} onChange={e => setSetting('quotationPrefix', e.target.value)} />
            </label>
          </Section>
        </div>

        <div>
          <Section title="System">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Date Format</span>
              <select style={inputStyle} value={s.dateFormat ?? 'DD/MM/YYYY'} onChange={e => setSetting('dateFormat', e.target.value)}>
                {['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].map(f => <option key={f}>{f}</option>)}
              </select>
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Time Zone</span>
              <select style={inputStyle} value={s.timezone ?? 'Asia/Dubai'} onChange={e => setSetting('timezone', e.target.value)}>
                {['Asia/Dubai', 'Asia/Riyadh', 'UTC'].map(t => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label style={{ display: 'block', marginBottom: 0 }}>
              <span style={labelStyle}>Language</span>
              <select style={inputStyle} value={s.language ?? 'English'} onChange={e => setSetting('language', e.target.value)}>
                {['English', 'Arabic'].map(l => <option key={l}>{l}</option>)}
              </select>
            </label>
          </Section>

          <Section title="Order & Printing Defaults">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Default Production Lead Time (days)</span>
              <input type="number" style={inputStyle} value={s.leadTimeDays ?? '3'} onChange={e => setSetting('leadTimeDays', e.target.value)} />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Low Stock Alert Threshold (units)</span>
              <input type="number" style={inputStyle} value={s.lowStockThreshold ?? '10'} onChange={e => setSetting('lowStockThreshold', e.target.value)} />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Order Number Prefix</span>
              <input style={inputStyle} value={s.orderPrefix ?? 'MPW-'} onChange={e => setSetting('orderPrefix', e.target.value)} />
            </label>
            <label style={{ display: 'block', marginBottom: 0 }}>
              <span style={labelStyle}>Online Deposit for Non-Designable Orders (%)</span>
              <input type="number" min={1} max={100} style={inputStyle} value={s.onlineDepositPct ?? '50'} onChange={e => setSetting('onlineDepositPct', e.target.value)} />
              <span style={{ fontSize: 11, color: '#94A3B8', display: 'block', marginTop: 4 }}>Deposit needed before production starts, for products that can't be designed in the studio. The balance is recorded later as installments.</span>
            </label>
          </Section>

          <Section title="Bank Transfers">
            <label style={{ display: 'block' }}>
              <span style={labelStyle}>Bank details for customers</span>
              <textarea style={{ ...inputStyle, minHeight: 96, resize: 'vertical' }} value={s.bankTransferDetails ?? ''} onChange={e => setSetting('bankTransferDetails', e.target.value)} placeholder={'Account name\nBank\nIBAN'} />
              <span style={{ fontSize: 11.5, color: '#64748B', display: 'block', marginTop: 4, lineHeight: 1.5 }}>Shown to a customer who has something to pay by bank transfer, on the order page and in the email.</span>
            </label>
          </Section>

          <Section title="Messages to Customers">
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, fontSize: 13, fontFamily: FONT }}>
              <input type="checkbox" checked={s.orderWhatsApp === 'true'} onChange={e => setSetting('orderWhatsApp', String(e.target.checked))} /> Send order updates by WhatsApp
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, fontSize: 13, fontFamily: FONT }}>
              <input type="checkbox" checked={s.orderSms === 'true'} onChange={e => setSetting('orderSms', String(e.target.checked))} /> Send order updates by SMS
            </label>
            <a href="/admin/email-templates?tab=connections" style={{ fontSize: 12.5, color: '#1D4ED8', fontFamily: FONT }}>See which services are connected</a>
          </Section>

          <Section title="Contact Form & Consultations">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Send new enquiries to</span>
              <input type="email" style={inputStyle} value={s.enquiryEmail ?? ''} onChange={e => setSetting('enquiryEmail', e.target.value)} placeholder={s.supportEmail || 'Support email above'} />
            </label>
            <span style={labelStyle}>Consultation days</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => {
                const on = consultDays.includes(String(i))
                return <button key={d} type="button" aria-pressed={on} onClick={() => setSetting('consultationDays', (on ? consultDays.filter(x => x !== String(i)) : [...consultDays, String(i)].sort()).join(',') || 'none')} style={{ padding: '6px 11px', borderRadius: 8, border: `1px solid ${on ? '#1D4ED8' : '#CBD5E1'}`, background: on ? '#EFF6FF' : '#fff', color: on ? '#1D4ED8' : '#475569', fontSize: 12.5, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }}>{d}</button>
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, maxWidth: 440 }}>
              {([['consultationStart', 'First consultation', '10'], ['consultationEnd', 'Last one ends', '17']] as const).map(([key, text, usual]) => (
                <label key={key}><span style={labelStyle}>{text}</span>
                  <select style={inputStyle} value={s[key] || usual} onChange={e => setSetting(key, e.target.value)}>{Array.from({ length: 25 }, (_, h) => <option key={h} value={String(h)}>{String(h).padStart(2, '0')}:00</option>)}</select>
                </label>
              ))}
            </div>
            <span style={{ fontSize: 11.5, color: '#64748B', display: 'block', marginTop: 6 }}>One hour each, UAE time.</span>
          </Section>

          <Section title="Social & Online">
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>Instagram</span>
              <input style={inputStyle} value={s.instagram ?? ''} onChange={e => setSetting('instagram', e.target.value)} placeholder="@myprintingworld" />
            </label>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={labelStyle}>WhatsApp Business Number</span>
              <input style={inputStyle} value={s.whatsapp ?? ''} onChange={e => setSetting('whatsapp', e.target.value)} placeholder="+971 50 XXX XXXX" />
            </label>
            <label style={{ display: 'block', marginBottom: 0 }}>
              <span style={labelStyle}>Google Maps Link</span>
              <input style={inputStyle} value={s.mapsLink ?? ''} onChange={e => setSetting('mapsLink', e.target.value)} placeholder="https://maps.google.com/..." />
            </label>
          </Section>
        </div>
      </div>
    </AdminLayout>
  )
}
