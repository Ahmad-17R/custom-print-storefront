import type { CSSProperties } from 'react'

export const FONT = "'Poppins', system-ui, sans-serif"
export const DARK = '#0F172A'
export const inputStyle: CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 13, fontFamily: FONT, color: DARK, boxSizing: 'border-box' }

export const aed = (v: unknown) => `AED ${Number(v ?? 0).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const day = (v: string | null | undefined) => v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
export const dayTime = (v: string | null | undefined) => v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
