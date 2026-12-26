import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { accountEmails, errorText } from '../../lib/api'
import { LOCAL_AUTH, supabase } from '../../lib/supabase'

// Forgotten password, choosing a new one, and confirming an email address

const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: '1.5px solid #CBD5E1', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', color: '#0F172A' }
const button: React.CSSProperties = { width: '100%', background: '#1D4ED8', color: '#fff', border: 'none', borderRadius: 10, padding: '13px 16px', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }
const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: '#1E293B', marginBottom: 6 }

function Card({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F8FAFC', padding: 24, fontFamily: "'Poppins', system-ui, sans-serif" }}>
      <main style={{ width: '100%', maxWidth: 420, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: 30, boxSizing: 'border-box' }}>
        <Link to="/" style={{ fontWeight: 700, fontSize: 18, color: '#0F172A', textDecoration: 'none' }}>myprintingworld</Link>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0F172A', margin: '22px 0 6px' }}>{title}</h1>
        {intro && <p style={{ color: '#475569', fontSize: 14.5, lineHeight: 1.6, margin: '0 0 20px' }}>{intro}</p>}
        {children}
      </main>
    </div>
  )
}
const Message = ({ ok, children }: { ok?: boolean; children: ReactNode }) => (
  <div role={ok ? 'status' : 'alert'} style={{ background: ok ? '#F0FDF4' : '#FEF2F2', color: ok ? '#166534' : '#B91C1C', borderRadius: 10, padding: '12px 14px', fontSize: 14, lineHeight: 1.6, marginBottom: 16 }}>{children}</div>
)
const Back = () => <p style={{ textAlign: 'center', fontSize: 14, margin: '20px 0 0' }}><Link to="/login" style={{ color: '#1D4ED8', fontWeight: 600 }}>Back to sign in</Link></p>

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [available, setAvailable] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState('')
  useEffect(() => { if (LOCAL_AUTH) accountEmails.options().then(o => setAvailable(o.resetByEmail)).catch(() => {}) }, [])
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const { message } = await accountEmails.forgot(email)
      // The account itself lives in Supabase then; our own server only knows the team logins
      if (!LOCAL_AUTH) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
        if (error) throw error
      }
      setDone(message)
    } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }
  if (!available) return <Card title="Forgot your password?"><Message>Password emails are not available yet. <Link to="/contact">Contact us</Link> and we will help you back into your account.</Message><Back /></Card>
  return (
    <Card title="Forgot your password?" intro="Enter your email. We will send you a link to choose a new password.">
      {err && <Message>{err}</Message>}
      {done ? <Message ok>{done} It can take a minute. Check the spam folder too.</Message> : <form onSubmit={send}>
        <label><span style={label}>Email address</span><input type="email" required autoFocus autoComplete="email" style={input} value={email} onChange={e => setEmail(e.target.value)} /></label>
        <button type="submit" disabled={busy} style={{ ...button, marginTop: 16 }}>{busy ? 'Sending…' : 'Send the link'}</button>
      </form>}
      <Back />
    </Card>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const { session, loading, signOut } = useAuth()
  const token = params.get('token')
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  // A Supabase link signs the visitor in just for this page instead of carrying our own token
  const usable = !!token || (!LOCAL_AUTH && !!session)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < 8) return setErr('Use at least 8 characters')
    if (pw !== again) return setErr('The two passwords are not the same')
    setBusy(true); setErr('')
    try {
      if (token) await accountEmails.reset(token, pw)
      else { const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw error }
      await signOut(); setDone(true)
    } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }
  if (done) return <Card title="Password changed"><Message ok>Your new password is ready.</Message><Link to="/login" style={{ ...button, display: 'block', textAlign: 'center', textDecoration: 'none', boxSizing: 'border-box' }}>Sign in</Link></Card>
  if (loading) return <Card title="One moment…">{null}</Card>
  if (!usable) return <Card title="This link does not work"><Message>The link is incomplete or was used already. <Link to="/forgot-password">Ask for a new one</Link>.</Message><Back /></Card>
  return (
    <Card title="Choose a new password">
      {err && <Message>{err}</Message>}
      <form onSubmit={save} style={{ display: 'grid', gap: 14 }}>
        <label><span style={label}>New password</span><input type="password" required minLength={8} autoFocus autoComplete="new-password" style={input} value={pw} onChange={e => setPw(e.target.value)} /></label>
        <label><span style={label}>New password again</span><input type="password" required autoComplete="new-password" style={input} value={again} onChange={e => setAgain(e.target.value)} /></label>
        <button type="submit" disabled={busy} style={button}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    </Card>
  )
}

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(token ? null : { ok: false, text: 'The link is incomplete. Open it again from the email.' })
  const asked = useRef(false)
  useEffect(() => {
    if (!token || asked.current) return
    asked.current = true
    accountEmails.verify(token).then(r => setState({ ok: true, text: r.message })).catch(e => setState({ ok: false, text: errorText(e) }))
  }, [token])
  return (
    <Card title={state ? state.ok ? 'Email confirmed' : 'Email not confirmed' : 'Confirming your email…'}>
      {state && <><Message ok={state.ok}>{state.text}</Message><Link to="/account" style={{ color: '#1D4ED8', fontWeight: 600, fontSize: 14 }}>Go to my account</Link></>}
    </Card>
  )
}
