import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { errorText } from '../../lib/api'
import { Btn } from './AdminLayout'
import { DARK, FONT, inputStyle } from '../lib/styles'

// Small building blocks shared by the newer admin pages

export function Field({ label, hint, children, style }: { label: string; hint?: ReactNode; children: ReactNode; style?: CSSProperties }) {
  return (
    <label style={{ display: 'block', ...style }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B', display: 'block', marginBottom: 4 }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 11.5, color: '#64748B', display: 'block', marginTop: 4, lineHeight: 1.5 }}>{hint}</span>}
    </label>
  )
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'ok' | 'info' | 'warn'; children: ReactNode }) {
  const c = { error: ['#FEF2F2', '#B91C1C'], ok: ['#F0FDF4', '#166534'], info: ['#EFF6FF', '#1E40AF'], warn: ['#FFFBEB', '#92400E'] }[tone]
  return <div role={tone === 'error' ? 'alert' : 'status'} style={{ background: c[0], color: c[1], padding: '10px 14px', borderRadius: 8, fontSize: 13, lineHeight: 1.5, marginBottom: 14, fontFamily: FONT }}>{children}</div>
}

// A dialog with a save button. `onSave` may throw: the message is shown and the dialog stays open.
export function FormModal({ title, onClose, onSave, saveLabel = 'Save', width = 520, danger, children }: { title: string; onClose: () => void; onSave?: () => Promise<unknown>; saveLabel?: string; width?: number; danger?: boolean; children: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  const save = async () => {
    if (busy || !onSave) return
    setBusy(true); setErr('')
    try { await onSave() } catch (e) { setErr(errorText(e)); setBusy(false) }
  }
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <form role="dialog" aria-modal="true" aria-label={title} onSubmit={e => { e.preventDefault(); save() }}
        style={{ background: '#fff', borderRadius: 14, padding: 26, width, maxWidth: '100%', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', fontFamily: FONT, boxSizing: 'border-box' }}>
        <h2 style={{ margin: '0 0 18px', fontSize: 16, fontWeight: 700, color: DARK }}>{title}</h2>
        {err && <Notice>{err}</Notice>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 22 }}>
          <button type="button" onClick={onClose} style={{ ...btn, background: '#fff', color: DARK, border: '1px solid #E2E8F0' }}>{onSave ? 'Cancel' : 'Close'}</button>
          {onSave && <button type="submit" disabled={busy} style={{ ...btn, background: danger ? '#DC2626' : '#1D4ED8', color: '#fff', border: 'none', opacity: busy ? 0.6 : 1 }}>{busy ? 'Working…' : saveLabel}</button>}
        </div>
      </form>
    </div>
  )
}
const btn: CSSProperties = { padding: '9px 18px', borderRadius: 8, fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: 'pointer' }

export const Row = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14 }}>{children}</div>
export const TextInput = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} style={{ ...inputStyle, ...p.style }} />
export const TextArea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={4} {...p} style={{ ...inputStyle, resize: 'vertical', ...p.style }} />
export const Select = ({ options, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) => (
  <select {...p} style={{ ...inputStyle, background: '#fff', ...p.style }}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
)
export const Actions = ({ children }: { children: ReactNode }) => <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{children}</div>
export const SmallBtn = ({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) => (
  <button type="button" onClick={e => { e.stopPropagation(); onClick() }} style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${danger ? '#FECACA' : '#E2E8F0'}`, background: '#fff', color: danger ? '#B91C1C' : DARK, fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap' }}>{label}</button>
)
export const Tabs = <T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) => (
  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
    {options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} style={{ padding: '6px 14px', borderRadius: 20, fontSize: 12.5, fontWeight: 600, fontFamily: FONT, cursor: 'pointer', border: `1px solid ${o.value === value ? '#1D4ED8' : '#E2E8F0'}`, background: o.value === value ? '#1D4ED8' : '#fff', color: o.value === value ? '#fff' : '#475569' }}>{o.label}</button>)}
  </div>
)

// Loads a list and keeps it fresh: { data, error, loading, reload }. `null` as the loader key waits.
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({ data: null, error: '', loading: true })
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let live = true
    load().then(data => { if (live) setState({ data, error: '', loading: false }) })
      .catch(e => { if (live) setState(s => ({ ...s, error: errorText(e), loading: false })) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` says when the loader changed
  }, [key, turn])
  const reload = useCallback(() => setTurn(t => t + 1), [])
  return { ...state, reload }
}

export function ListState({ loading, error, empty, reload, children }: { loading: boolean; error: string; empty?: string | false; reload: () => void; children: ReactNode }) {
  if (error) return <Notice>{error} <Btn label="Try again" variant="secondary" onClick={reload} /></Notice>
  if (loading) return <div style={{ padding: 48, textAlign: 'center', color: '#64748B', fontFamily: FONT }}>Loading…</div>
  if (empty) return <div style={{ padding: 48, textAlign: 'center', color: '#64748B', fontFamily: FONT, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, fontSize: 14 }}>{empty}</div>
  return <>{children}</>
}
