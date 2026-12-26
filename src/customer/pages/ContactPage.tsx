import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { errorText, fetchConsultationSlots, fetchStorefront, sendEnquiry, type StorefrontSettings } from '../../lib/api'

const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '11px 13px', border: '1.5px solid #CBD5E1', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', color: '#0F172A', background: '#fff' }
const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: '#1E293B', marginBottom: 6 }
const uaeDay = (plusDays: number) => new Date(Date.now() + plusDays * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' })

export function ContactPage() {
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const consult = params.get('type') === 'consultation'
  const [contact, setContact] = useState<StorefrontSettings['contact'] | null>(null)
  const [f, setF] = useState({ name: '', email: '', phone: '', company: '', topic: '', message: '', website: '' })
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<string[] | null>(null)
  const [slot, setSlot] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState('')
  const set = (patch: Partial<typeof f>) => setF(v => ({ ...v, ...patch }))

  useEffect(() => { fetchStorefront().then(s => setContact(s.contact)).catch(() => {}) }, [])
  useEffect(() => { if (user) setF(v => ({ ...v, name: v.name || String(user.user_metadata?.full_name ?? ''), email: v.email || (user.email ?? '') })) }, [user])
  const pickDay = (day: string) => {
    setDate(day); setSlot(''); setSlots(null); setErr('')
    if (day) fetchConsultationSlots(day).then(r => setSlots(r.slots)).catch(e => { setSlots([]); setErr(errorText(e)) })
  }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (consult && !slot) return setErr('Choose a day and time for the consultation')
    setBusy(true); setErr('')
    try { setDone((await sendEnquiry({ ...f, kind: consult ? 'consultation' : 'contact', ...(consult ? { preferredAt: slot } : {}) })).message) }
    catch (x) { setErr(errorText(x)); if (consult && date) fetchConsultationSlots(date).then(r => setSlots(r.slots)).catch(() => {}) }
    finally { setBusy(false) }
  }
  const tab = (on: boolean): React.CSSProperties => ({ flex: 1, padding: '11px 14px', borderRadius: 10, border: `1.5px solid ${on ? '#1D4ED8' : '#CBD5E1'}`, background: on ? '#EFF6FF' : '#fff', color: on ? '#1D4ED8' : '#334155', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' })
  const ways = contact && [
    contact.phone && { label: 'Phone', text: contact.phone, href: `tel:${contact.phone.replace(/[^\d+]/g, '')}` },
    contact.whatsapp && { label: 'WhatsApp', text: contact.whatsapp, href: `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}` },
    contact.email && { label: 'Email', text: contact.email, href: `mailto:${contact.email}` },
    contact.address && { label: 'Address', text: contact.address },
    contact.hours && { label: 'Opening hours', text: contact.hours },
  ].filter(w => !!w)

  return (
    <div style={{ background: '#F8FAFC', fontFamily: "'Poppins', system-ui, sans-serif", padding: '44px 20px 64px' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <h1 style={{ fontSize: 30, fontWeight: 800, color: '#0F172A', margin: '0 0 8px', letterSpacing: '-0.02em' }}>{consult ? 'Book a free consultation' : 'Contact us'}</h1>
        <p style={{ color: '#475569', fontSize: 15, lineHeight: 1.6, margin: '0 0 26px', maxWidth: 600 }}>{consult ? 'Pick a time and tell us what you need. We will talk through your website, your print order or both.' : 'Ask about an order, a quote or your artwork. We reply by email.'}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 24, alignItems: 'start' }}>
          <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 24, gridColumn: ways?.length ? 'span 1' : '1 / -1' }}>
            {done ? <div role="status">
              <h2 style={{ fontSize: 20, margin: '0 0 8px', color: '#166534' }}>Sent</h2>
              <p style={{ fontSize: 15, lineHeight: 1.6, color: '#334155', margin: '0 0 18px' }}>{done}</p>
              <Link to="/catalog" style={{ color: '#1D4ED8', fontWeight: 600 }}>Browse products</Link>
            </div> : <form onSubmit={send} style={{ display: 'grid', gap: 15 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" aria-pressed={!consult} style={tab(!consult)} onClick={() => setParams({}, { replace: true })}>Message</button>
                <button type="button" aria-pressed={consult} style={tab(consult)} onClick={() => setParams({ type: 'consultation' }, { replace: true })}>Free consultation</button>
              </div>
              {err && <div role="alert" style={{ background: '#FEF2F2', color: '#B91C1C', borderRadius: 10, padding: '11px 14px', fontSize: 14 }}>{err}</div>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 14 }}>
                <label><span style={label}>Your name</span><input required autoComplete="name" maxLength={80} style={input} value={f.name} onChange={e => set({ name: e.target.value })} /></label>
                <label><span style={label}>Email</span><input type="email" required autoComplete="email" style={input} value={f.email} onChange={e => set({ email: e.target.value })} /></label>
                <label><span style={label}>Phone{consult ? '' : ' (optional)'}</span><input type="tel" required={consult} autoComplete="tel" maxLength={40} style={input} value={f.phone} onChange={e => set({ phone: e.target.value })} /></label>
                <label><span style={label}>Company (optional)</span><input autoComplete="organization" maxLength={120} style={input} value={f.company} onChange={e => set({ company: e.target.value })} /></label>
              </div>
              {consult && <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                <label><span style={label}>Day</span><input type="date" required min={uaeDay(0)} max={uaeDay(59)} style={input} value={date} onChange={e => pickDay(e.target.value)} /></label>
                {date && <div style={{ marginTop: 12 }}>
                  <span style={label}>Time (UAE)</span>
                  {slots === null ? <span style={{ fontSize: 14, color: '#64748B' }}>Looking for free times…</span>
                    : !slots.length ? <span style={{ fontSize: 14, color: '#92400E' }}>No free times on this day. Please choose another one.</span>
                    : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{slots.map(s => <button key={s} type="button" aria-pressed={slot === s} onClick={() => setSlot(s)} style={{ ...tab(slot === s), flex: 'none', padding: '9px 14px' }}>{time(s)}</button>)}</div>}
                </div>}
              </fieldset>}
              <label><span style={label}>{consult ? 'What is it about?' : 'Subject (optional)'}</span><input maxLength={120} required={consult} placeholder={consult ? 'A new website, corporate printing…' : ''} style={input} value={f.topic} onChange={e => set({ topic: e.target.value })} /></label>
              <label><span style={label}>Message</span><textarea required minLength={5} maxLength={4000} rows={5} style={{ ...input, resize: 'vertical' }} value={f.message} onChange={e => set({ message: e.target.value })} /></label>
              {/* Hidden from people; bots fill it in and are ignored */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => set({ website: e.target.value })} style={{ position: 'absolute', left: -9999, width: 1, height: 1 }} />
              <button type="submit" disabled={busy} style={{ background: '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, padding: '13px 18px', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>{busy ? 'Sending…' : consult ? 'Book the consultation' : 'Send message'}</button>
            </form>}
          </section>
          {!!ways?.length && <aside style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 24, display: 'grid', gap: 16 }}>
            {ways.map(w => <div key={w.label}><div style={{ fontSize: 12.5, fontWeight: 600, color: '#64748B' }}>{w.label}</div><div style={{ fontSize: 15, color: '#0F172A', whiteSpace: 'pre-line', lineHeight: 1.6 }}>{'href' in w && w.href ? <a href={w.href} style={{ color: '#1D4ED8', textDecoration: 'none', fontWeight: 600 }}>{w.text}</a> : w.text}</div></div>)}
          </aside>}
        </div>
      </div>
    </div>
  )
}
