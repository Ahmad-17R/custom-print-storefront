import { useCallback, useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { useCart } from '../../context/CartContext'
import { errorText, fetchCatalog } from '../../lib/api'
import { getDesign, type Design } from '../lib/designs'

const FONT = "'Poppins', system-ui, sans-serif"

export function DesignReviewPage() {
  const [params] = useSearchParams()
  const id = params.get('design') ?? ''
  const [design, setDesign] = useState<Design | null | undefined>()     // undefined while loading
  useEffect(() => { let live = true; getDesign(id).then(d => { if (live) setDesign(d) }); return () => { live = false } }, [id])
  if (design === undefined) return null
  return <Review key={id} id={id} design={design?.sides.length ? design : null} />
}

function Review({ id, design }: { id: string; design: Design | null }) {
  const navigate = useNavigate()
  const { addItem } = useCart()
  const [at, setAt] = useState(0)
  const [approved, setApprove] = useState(false)
  const [error, setError] = useState('')
  const zones = design?.sides ?? [], zone = zones[at] ?? { label: 'Front', width: 90, height: 54 }, file = zones[at]?.file
  const show = useCallback((img: HTMLImageElement) => {
    if (!file) return
    const url = img.src = URL.createObjectURL(file)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const close = () => navigate(design ? `/editor?design=${id}` : '/catalog')
  const cont = async () => {
    if (!approved || !design) return
    try {
      let line = design.line
      if (!line) {        // the design tool was opened without choosing a product first
        const product = (await fetchCatalog()).find(p => p.editorTemplate === design.templateKey)
        if (!product) return setError('This product is not in the shop right now.')
        line = { productId: product.id, slug: product.slug, name: product.name, options: [], unitPrice: Number(product.basePrice), qty: 1 }
      }
      addItem({ ...line, id: `design::${id}`, image: design.thumb, qty: line.qty || 1, designId: id })
      navigate('/cart')
    } catch (e) { setError(errorText(e)) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: '#fff', display: 'flex', fontFamily: FONT }}>
      {/* ── Left: the customer's actual design ── */}
      <div style={{ flex: 1, background: '#F4F4F5', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, minWidth: 0 }}>
        <div style={{ maxWidth: '100%', width: `min(560px, ${(62 * zone.width / zone.height).toFixed(2)}vh)` }}>
          <div style={{ width: '100%', aspectRatio: `${zone.width} / ${zone.height}`, background: '#fff', boxShadow: '0 12px 44px rgba(0,0,0,0.16)', borderRadius: 4, position: 'relative', overflow: 'hidden' }}>
            {file
              ? <img ref={show} alt={`Your design ${zone.label}`} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
              : <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: 13 }}>Your design ({zone.label})</div>}
          </div>
          <div style={{ textAlign: 'center', marginTop: 10, fontSize: 12, color: '#94A3B8' }}>{zone.width} × {zone.height} mm</div>
        </div>

        {/* Side toggle */}
        {zones.length > 1 && (
          <div style={{ display: 'flex', gap: 12, marginTop: 22 }}>
            {zones.map((z, i) => (
              <button key={z.label} onClick={() => setAt(i)}
                style={{ padding: '10px 26px', borderRadius: 8, fontFamily: FONT, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: '#fff', color: '#111827', border: `1.5px solid ${at === i ? '#111827' : '#E2E8F0'}` }}>
                {z.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Right: review panel ── */}
      <div style={{ width: 560, maxWidth: '46vw', display: 'flex', flexDirection: 'column', padding: '48px 56px 32px', position: 'relative', boxSizing: 'border-box' }}>
        <button onClick={close} aria-label="Close" style={{ position: 'absolute', top: 24, right: 28, background: 'none', border: 'none', cursor: 'pointer', color: '#111827', padding: 6 }}>
          <X size={26} />
        </button>

        <h1 style={{ fontSize: 34, fontWeight: 800, color: '#111827', margin: '0 0 14px', letterSpacing: '-0.02em' }}>Review your design</h1>
        <p style={{ fontSize: 16, color: '#374151', margin: '0 0 28px' }}>Double-check the following details before you continue.</p>
        {error && <div role="alert" style={{ background: '#FEF2F2', color: '#B91C1C', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 20 }}>{error}</div>}
        {!design && <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 20 }}>We couldn't load your design preview — go back and open the editor again if the sides look blank.</div>}

        <ul style={{ listStyle: 'disc', paddingLeft: 22, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <li style={{ fontSize: 16, color: '#111827' }}>Text is clear and easy to read</li>
          <li style={{ fontSize: 16, color: '#111827' }}>Information is spelled correctly</li>
          <li style={{ fontSize: 16, color: '#111827' }}>Images are sharp with no blurring</li>
        </ul>

        <div style={{ flex: 1 }} />

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: 16 }}>
          <input type="checkbox" checked={approved} onChange={e => setApprove(e.target.checked)} style={{ width: 18, height: 18, cursor: 'pointer' }} />
          <span style={{ fontSize: 15, color: '#111827' }}>I have reviewed and approve my design.</span>
        </label>

        <button onClick={cont} disabled={!approved || !design}
          style={{ width: '100%', padding: '15px 0', borderRadius: 10, border: 'none', fontFamily: FONT, fontSize: 16, fontWeight: 700, marginBottom: 12,
            background: approved && design ? '#3FB6E6' : '#BFE6F5', color: '#fff', cursor: approved && design ? 'pointer' : 'not-allowed', transition: 'background 0.15s' }}>
          Continue
        </button>
        <button onClick={close}
          style={{ width: '100%', padding: '14px 0', borderRadius: 10, background: '#fff', color: '#111827', border: '1.5px solid #E2E8F0', fontFamily: FONT, fontSize: 16, fontWeight: 600, cursor: 'pointer' }}>
          {design ? 'Edit my design' : 'Browse products'}
        </button>
      </div>
    </div>
  )
}
