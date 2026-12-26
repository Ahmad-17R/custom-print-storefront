import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorText, loginInternal, updateMyAccount } from '../../lib/api'
import { useAuth } from '../lib/AuthContext'

const FONT = "'Poppins', system-ui, sans-serif"
const DARK = '#0F172A'

export function AdminLoginPage() {
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [identifier, setId] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true); setErr('')
    try {
      const { employee } = await loginInternal(identifier.trim(), password)
      setUser(employee)
      // Always land on the dashboard; AdminGate bounces to the first available page if not granted
      navigate('/admin', { replace: true })
    } catch (e) {
      setErr(errorText(e, 'Login failed'))
    } finally { setLoading(false) }
  }

  const inp: React.CSSProperties = { width: '100%', padding: '11px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 14, fontFamily: FONT, outline: 'none', boxSizing: 'border-box' }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)', fontFamily: FONT, padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 18, padding: 36, width: 400, maxWidth: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 22, fontWeight: 800, color: DARK, letterSpacing: -0.5 }}>MyPrintingWorld</div>
          <div style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>Staff & Admin Sign In</div>
        </div>

        {err && <div style={{ background: '#FEF2F2', color: '#B91C1C', padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 16 }}>{err}</div>}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 5 }}>Email or Employee No.</label>
            <input style={inp} value={identifier} onChange={e => setId(e.target.value)} placeholder="ali@company.ae or EMP-001" autoFocus />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 5 }}>Password</label>
            <input type="password" style={inp} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button type="submit" disabled={loading || !identifier || !password}
            style={{ marginTop: 6, padding: '12px', borderRadius: 10, border: 'none', background: (loading || !identifier || !password) ? '#CBD5E1' : DARK, color: '#fff', fontSize: 15, fontWeight: 700, fontFamily: FONT, cursor: (loading || !identifier || !password) ? 'not-allowed' : 'pointer' }}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: 20, fontSize: 11, color: '#94A3B8' }}>
          Internal staff access only. Customers shop on the main store.
        </div>
      </div>
    </div>
  )
}

// Shown instead of the panel while the account still has a password that must be replaced
export function NewPasswordPage() {
  const { user, setUser, logout } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== again) { setErr('The two new passwords are not the same.'); return }
    setBusy(true); setErr('')
    try { setUser((await updateMyAccount({ currentPassword: current, newPassword: next })).employee) }
    catch (e) { setErr(errorText(e)); setBusy(false) }
  }
  const field = (label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <label style={{ display: 'block' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 5 }}>{label}</span>
      <input type="password" autoComplete={autoComplete} value={value} onChange={e => set(e.target.value)} required style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 14, fontFamily: FONT, boxSizing: 'border-box' }} />
    </label>
  )
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)', fontFamily: FONT, padding: 20 }}>
      <form onSubmit={submit} style={{ background: '#fff', borderRadius: 18, padding: 36, width: 400, maxWidth: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800, color: DARK, margin: 0 }}>Choose a new password</h1>
          <p style={{ fontSize: 13, color: '#64748B', margin: '6px 0 0', lineHeight: 1.5 }}>Hello {user?.name}. Your account still has a starting password. Choose your own to continue: 8 characters or more.</p>
        </div>
        {err && <div role="alert" style={{ background: '#FEF2F2', color: '#B91C1C', padding: '10px 14px', borderRadius: 10, fontSize: 13 }}>{err}</div>}
        {field('Current password', current, setCurrent, 'current-password')}
        {field('New password', next, setNext, 'new-password')}
        {field('New password again', again, setAgain, 'new-password')}
        <button type="submit" disabled={busy} style={{ padding: 12, borderRadius: 10, border: 'none', background: DARK, color: '#fff', fontSize: 15, fontWeight: 700, fontFamily: FONT, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Save and continue'}</button>
        <button type="button" onClick={logout} style={{ background: 'none', border: 'none', color: '#64748B', fontSize: 13, fontFamily: FONT, cursor: 'pointer' }}>Sign out</button>
      </form>
    </div>
  )
}
