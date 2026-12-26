import { useState } from 'react'
import { errorText, sendReview, type ProductExtras } from '../../lib/api'

const GOLD = '#B45309'
export function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  return <span role="img" aria-label={`${rating} out of 5 stars`} style={{ color: GOLD, fontSize: size, letterSpacing: 1, whiteSpace: 'nowrap' }}>{'★'.repeat(Math.round(rating))}<span style={{ color: '#CBD5E1' }}>{'★'.repeat(5 - Math.round(rating))}</span></span>
}

// Real reviews only: written after a delivered order and checked by our team
export function ProductReviews({ extras }: { extras: ProductExtras | null }) {
  const { reviews, rating } = extras ?? { reviews: [], rating: { average: 0, count: 0, stars: {} as Record<string, number> } }
  return (
    <div id="reviews" style={{ marginTop: 52, fontFamily: 'system-ui' }}>
      <h2 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 700, fontSize: 20, color: '#0F172A', marginBottom: 14 }}>Reviews</h2>
      {!rating.count ? <p style={{ color: '#64748B', fontSize: 14, margin: 0 }}>No reviews yet. Customers can review a product after it is delivered.</p> : <>
        <div style={{ display: 'flex', gap: 32, backgroundColor: 'white', borderRadius: 14, padding: '22px 26px', border: '1px solid #E2E8F0', marginBottom: 24, flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center', minWidth: 80 }}>
            <div style={{ fontSize: 48, fontWeight: 800, color: '#0F172A', fontFamily: "'Poppins', system-ui", lineHeight: 1 }}>{rating.average.toFixed(1)}</div>
            <div style={{ marginTop: 6 }}><Stars rating={rating.average} /></div>
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>{rating.count} review{rating.count === 1 ? '' : 's'}</div>
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            {[5, 4, 3, 2, 1].map(n => {
              const share = Math.round((rating.stars[n] ?? 0) / rating.count * 100)
              return <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, fontSize: 12, color: '#64748B' }}>
                <span style={{ width: 48 }}>{n} star{n === 1 ? '' : 's'}</span>
                <div style={{ flex: 1, height: 6, background: '#E2E8F0', borderRadius: 3, overflow: 'hidden' }}><div style={{ width: `${share}%`, height: '100%', background: '#F59E0B' }} /></div>
                <span style={{ width: 34, textAlign: 'right' }}>{share}%</span>
              </div>
            })}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {reviews.map(r => (
            <article key={r.id} style={{ backgroundColor: 'white', borderRadius: 12, border: '1px solid #E2E8F0', padding: '18px 22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8, gap: 12 }}>
                <div>
                  <span style={{ fontWeight: 700, fontSize: 14, color: '#0F172A' }}>{r.authorName}</span> <span style={{ fontSize: 11, background: '#D1FAE5', color: '#065F46', borderRadius: 4, padding: '2px 7px', fontWeight: 600 }}>Verified order</span>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{new Date(r.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</div>
                </div>
                <Stars rating={r.rating} />
              </div>
              {r.title && <strong style={{ fontSize: 14 }}>{r.title}</strong>}
              <p style={{ fontSize: 14, color: '#334155', lineHeight: 1.65, margin: 0, wordBreak: 'break-word' }}>{r.body}</p>
              {r.reply && <div style={{ marginTop: 12, borderLeft: '3px solid #BFDBFE', paddingLeft: 12, fontSize: 13.5, color: '#475569', lineHeight: 1.6 }}><strong>Our reply</strong><br />{r.reply}</div>}
            </article>
          ))}
        </div>
      </>}
    </div>
  )
}

export function ReviewForm({ productId, productName, token, onSent }: { productId: string; productName: string; token: string; onSent: () => void }) {
  const [rating, setRating] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #CBD5E1', borderRadius: 9, fontSize: 14, fontFamily: 'inherit' }
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rating) return setNote('Choose 1 to 5 stars')
    setBusy(true); setNote('')
    try { setNote((await sendReview(token, { productId, rating, title: title.trim() || undefined, body })).message); setDone(true); onSent() }
    catch (err) { setNote(errorText(err)) } finally { setBusy(false) }
  }
  if (done) return <p role="status" style={{ color: '#166534', fontSize: 14, margin: '10px 0' }}>{note}</p>
  return (
    <form onSubmit={send} style={{ display: 'grid', gap: 10, padding: '14px 0', borderBottom: '1px solid #F1F5F9' }}>
      <strong style={{ fontSize: 14 }}>{productName}</strong>
      <div role="radiogroup" aria-label={`Stars for ${productName}`} style={{ display: 'flex', gap: 4 }}>
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? '' : 's'}`} onClick={() => setRating(n)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 28, lineHeight: 1, padding: 2, color: n <= rating ? '#F59E0B' : '#CBD5E1' }}>★</button>)}
      </div>
      <input style={input} aria-label="Title" placeholder="Title (optional)" maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
      <textarea style={{ ...input, resize: 'vertical' }} aria-label="Your review" placeholder="How was the print quality, the colours, the delivery?" rows={3} required minLength={10} maxLength={2000} value={body} onChange={e => setBody(e.target.value)} />
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={busy} style={{ background: '#1D4ED8', color: '#fff', border: 'none', borderRadius: 9, padding: '10px 18px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Sending…' : 'Send review'}</button>
        {note && <span role="alert" style={{ color: '#B91C1C', fontSize: 13 }}>{note}</span>}
      </div>
    </form>
  )
}
