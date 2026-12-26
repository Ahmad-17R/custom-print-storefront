import { Link, useParams } from 'react-router-dom'
import type { InfoPageKey } from '../../lib/api'
import { INFO_TITLES, useInfoPages } from '../lib/infoPages'

const FONT = "'Poppins', system-ui, sans-serif"

export function InfoPage() {
  const { page = '' } = useParams()
  const { loaded, text } = useInfoPages()
  const key = page in INFO_TITLES ? page as InfoPageKey : null
  const body = key ? text(key) : ''
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px 80px', fontFamily: 'system-ui, sans-serif', color: '#334155' }}>
      {!loaded ? <p>Loading…</p>
        : !key || !body ? <><h1 style={{ fontFamily: FONT, color: '#0F172A' }}>Page not found</h1><p>This page is not available. <Link to="/contact">Contact us</Link> if you have a question.</p></>
        : <><h1 style={{ fontFamily: FONT, fontSize: 30, color: '#0F172A', margin: '0 0 20px' }}>{INFO_TITLES[key]}</h1><div style={{ whiteSpace: 'pre-line', lineHeight: 1.75, fontSize: 15 }}>{body}</div></>}
    </div>
  )
}
