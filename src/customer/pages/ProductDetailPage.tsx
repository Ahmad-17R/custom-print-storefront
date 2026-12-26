import { useState, useRef, useEffect, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useCart } from '../../context/CartContext'
import { money, PRODUCT_IMAGE, useSimilarProducts } from '../lib/shopProducts'
import { fetchCatalogProduct, fetchProductExtras, catalogImageUrl, portal, type CatalogProduct, type ProductExtras } from '../../lib/api'
import { ProductReviews, Stars } from '../components/Reviews'
import { useAuth } from '../../context/AuthContext'
import { useShopVat, vatTag } from '../../lib/shopVat'
import {
  configuredPrice,
  hasQuantityField,
  isQuantityField,
  initialSelections,
  mapCatalogFields,
  missingRequiredFields,
  optionDisplayLabel,
  selectedConfigurationLabels,
  selectedFieldValues,
  productPageFields,
  type ConfigField,
  type ConfigSelections,
} from '../lib/productConfigurator'
import { saveArtwork, startDesign } from '../lib/designs'

// Extra selling text for the starter products. Name, price, options and pictures come from the shop.
interface Copy { longDescription: string[]; highlights: string[]; careInstructions?: string[]; images: string[]; badge?: string }

const ARTWORK_TYPES = '.pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.ai,.eps,.zip', ARTWORK_MB = 50     // what the server takes

const img = (id: string, w = 700, h = 500) =>
  `https://images.unsplash.com/${id}?w=${w}&h=${h}&q=80&auto=format&fit=crop`

const COPY: Record<string, Copy> = {
  'business-cards': {
    badge: 'Bestseller',
    longDescription: [
      'Our business cards are printed at 300 DPI on premium 350 GSM paper. Whether you prefer a clean matte look or a glossy sheen, we have the finish for you.',
      'Available in standard, square, and rounded corner formats. Order in quantities from 50 to 5,000 with no compromise on quality. Every order includes a free digital proof before we go to print.',
    ],
    highlights: ['350 GSM premium stock', '300 DPI precision print', '24-hr express available', 'Matte, gloss & soft-touch finishes', 'Free PDF proof before print'],
    careInstructions: ['Store flat in a dry place', 'Avoid direct sunlight for extended periods', 'Handle with clean hands to prevent smudging'],
    images: [
      img('photo-1607082348824-0a96f2a4b9da'), img('photo-1553484771-371a605b060b'),
      img('photo-1572021335469-31706a17aaef'),
      img('photo-1560179707-f14e90ef3623'),
    ],
  },
  'letterhead': {
    longDescription: [
      'Our letterheads are printed on 100 GSM bright-white bond, perfectly suited for laser or inkjet printing after delivery.',
      'Available as single or double-sided, with optional watermark. Ideal for proposals, contracts, and official communications.',
    ],
    highlights: ['100 GSM bright-white bond', 'Single or double sided', 'Optional watermark', 'Full-bleed printing', 'Quantities from 50 to 5000'],
    images: [
      img('photo-1586281380349-632531db7ed4'), img('photo-1456324504439-367cee3b3c32'),
      img('photo-1588681664899-f142ff2dc9b1'), img('photo-1497032628192-86f99bcd76bc'),
      img('photo-1527980965255-d3b416303d12'),
    ],
  },
  'flyers': {
    longDescription: [
      'Stand out in any crowd with our high-impact flyers. Printed on premium 170 GSM gloss paper with rich, full-bleed colors.',
      'We support full CMYK color printing with a free PDF proof. Sizes from A6 to A4.',
    ],
    highlights: ['170 GSM gloss paper', 'Full CMYK color', 'A6, A5, A4 sizes', 'Free PDF proof', '48-hr standard turnaround'],
    images: [
      img('photo-1561070791-2526d30994b5'), img('photo-1542744173-8e7e53415bb0'),
      img('photo-1504711434969-e33886168f5c'), img('photo-1578575437130-527eed3abbec'),
    ],
  },
  'brochures': {
    longDescription: [
      'Perfect for sales packs, product catalogues or event handouts. Printed on 200 GSM silk and professionally folded to A4 or DL.',
      'Choose from bi-fold or tri-fold options with full-bleed printing inside and out.',
    ],
    highlights: ['200 GSM silk stock', 'Bi-fold & tri-fold', 'Full-bleed inside & out', 'A4 or DL folded size', '3–5 day turnaround'],
    images: [
      img('photo-1543269865-cbf427effbad'), img('photo-1524758631624-e2822e304c36'),
      img('photo-1497366811353-6870744d04b2'), img('photo-1578574577315-3fbeb0cecdc2'),
      img('photo-1542744094-3a31f272c490'),
    ],
  },
  'envelopes': {
    longDescription: [
      'Our custom printed envelopes are produced on 90 GSM white wove or kraft paper and are compatible with standard postage.',
      'Available with full-color print on the front flap, back, or both sides.',
    ],
    highlights: ['90 GSM white wove or kraft', 'DL, C5, C4 sizes', 'Full-color print', 'Self-seal or gummed', 'MOQ 100 units'],
    images: [
      img('photo-1596526131083-e8c633c948d2'), img('photo-1579389083078-4e7018379f7e'),
      img('photo-1588681664899-f142ff2dc9b1'), img('photo-1497032628192-86f99bcd76bc'),
      img('photo-1527980965255-d3b416303d12'),
    ],
  },
  'rollup-banners': {
    longDescription: [
      'Our roll-up banners use a premium retractable aluminium base and are printed on 510 GSM satin-finish banner media.',
      'Available in standard, wide and compact sizes. Includes a carry bag and base.',
    ],
    highlights: ['510 GSM satin banner media', 'Aluminium retractable base', 'Includes carry bag', 'UV-resistant inks', '1–2 day turnaround'],
    images: [
      img('photo-1540575467063-178a50c2df87'), img('photo-1504711434969-e33886168f5c'),
      img('photo-1505373877841-8d25f7d46678'), img('photo-1478720568477-152d9b164e26'),
      img('photo-1559136555-9303baea8ebd'),
    ],
  },
  'stickers': {
    longDescription: [
      'Ideal for packaging, branding, events and giveaways. Our stickers are printed on durable vinyl with a waterproof finish — perfect for bottles, boxes, or laptops.',
      'Choose your shape: circle, square, rectangle, or custom die-cut. Gloss or matte laminate available.',
    ],
    highlights: ['Waterproof vinyl or paper stock', 'Die-cut to any shape', 'Gloss or matte finish', 'Indoor & outdoor durable', 'From 50 units'],
    images: [
      img('photo-1572375992501-4b0892d50c69'), img('photo-1626785774573-4b799315345d'),
      img('photo-1563694983011-6f4d90358083'), img('photo-1611532736597-de2d4265fba3'),
      img('photo-1576502200916-3808e07386a5'),
    ],
  },
  'notebooks': {
    longDescription: [
      'Hardcover A5 notebooks with a smooth printed cover and 96 sheets of 80 GSM ruled inner pages.',
      'Perfect for corporate gifting, conferences, and onboarding kits. Includes a ribbon bookmark and elastic closure.',
    ],
    highlights: ['A5 hardcover format', '96 ruled inner pages (80 GSM)', 'Ribbon bookmark included', 'Elastic closure band', 'Minimum 25 units'],
    images: [
      img('photo-1544816155-12df9643f363'), img('photo-1531346680769-a1d79b57de5c'),
      img('photo-1456324504439-367cee3b3c32'), img('photo-1512820790803-83ca734da794'),
      img('photo-1585776245991-cf89dd7fc73a'),
    ],
  },
}

const DEFAULT_COPY: Copy = {
  longDescription: ['Premium quality printing delivered across UAE.'],
  highlights: ['Fast delivery', 'Premium quality', 'Free PDF proof'],
  images: [PRODUCT_IMAGE],
}

// ── Icons ─────────────────────────────────────────────────────────────────────
const CheckIcon = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
    <circle cx="6.5" cy="6.5" r="6.5" fill="#D1FAE5"/>
    <path d="M3.5 6.5l2 2 4-4" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)
const TruckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
    <circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
)
const ClockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
)
const FileIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
  </svg>
)
const ShieldIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  </svg>
)
const PencilIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
)
const UploadIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>
    <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
  </svg>
)
const ChevronDown = ({ open }: { open: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
    style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
    <polyline points="6 9 12 15 18 9"/>
  </svg>
)

// ── Sub-components ────────────────────────────────────────────────────────────
function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="pdp-faq-item">
      <button className="pdp-faq-btn" onClick={() => setOpen(o => !o)}>
        <span>{q}</span>
        <ChevronDown open={open} />
      </button>
      {open && <div className="pdp-faq-body">{a}</div>}
    </div>
  )
}

function ConfigFieldControl({
  field,
  value,
  onChange,
}: {
  field: ConfigField
  value: string | string[] | undefined
  onChange: (value: string | string[]) => void
}) {
  const stringValue = Array.isArray(value) ? '' : value ?? ''
  const selectedValues = Array.isArray(value) ? value : value ? [value] : []
  const inputStyle = {
    width: '100%', padding: '10px 12px', borderRadius: 8,
    border: `1.5px solid ${selectedValues.length || stringValue ? '#1D4ED8' : '#E2E8F0'}`,
    fontSize: 14, fontFamily: 'system-ui', color: '#0F172A',
    backgroundColor: 'white', outline: 'none', boxSizing: 'border-box' as const,
  }

  let control: React.ReactNode
  if (field.type === 'dropdown') {
    control = (
      <select value={stringValue} onChange={event => onChange(event.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
        <option value="">{field.placeholder || `Select ${field.label.toLowerCase()}…`}</option>
        {field.options.map(option => (
          <option key={option.id} value={option.value}>{optionDisplayLabel(option)}</option>
        ))}
      </select>
    )
  } else if (field.type === 'radio') {
    control = (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        {field.options.map(option => {
          const selected = stringValue === option.value
          return (
            <button key={option.id} type="button" onClick={() => onChange(option.value)} style={{
              padding: '7px 13px', borderRadius: 7, cursor: 'pointer', fontSize: 13, fontFamily: 'system-ui',
              fontWeight: selected ? 700 : 400,
              border: `1.5px solid ${selected ? '#1D4ED8' : '#E2E8F0'}`,
              backgroundColor: selected ? '#EFF6FF' : '#F8FAFC',
              color: selected ? '#1D4ED8' : '#475569', transition: 'all 0.12s ease',
            }}>{optionDisplayLabel(option)}</button>
          )
        })}
      </div>
    )
  } else if (field.type === 'checkbox') {
    const options = field.options.length
      ? field.options
      : [{ id: `${field.id}:yes`, label: 'Yes', value: 'yes', priceModifier: 0, isDefault: false }]
    control = (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {options.map(option => {
          const checked = selectedValues.includes(option.value)
          return (
            <label key={option.id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 11px', border: `1.5px solid ${checked ? '#1D4ED8' : '#E2E8F0'}`, borderRadius: 7, cursor: 'pointer', fontSize: 13, color: checked ? '#1D4ED8' : '#475569', background: checked ? '#EFF6FF' : '#F8FAFC' }}>
              <input type="checkbox" checked={checked} onChange={() => onChange(checked ? selectedValues.filter(item => item !== option.value) : [...selectedValues, option.value])} style={{ accentColor: '#1D4ED8' }} />
              {optionDisplayLabel(option)}
            </label>
          )
        })}
      </div>
    )
  } else if (field.type === 'textarea') {
    control = <textarea value={stringValue} onChange={event => onChange(event.target.value)} rows={3} placeholder={field.placeholder} style={{ ...inputStyle, resize: 'vertical' }} />
  } else if (field.type === 'file_upload') {
    control = (
      <div>
        <input type="file" onChange={event => onChange(event.target.files?.[0]?.name ?? '')} style={{ ...inputStyle, padding: 8 }} />
        {stringValue && <div style={{ fontSize: 12, color: '#1D4ED8', marginTop: 5 }}>Selected: {stringValue}</div>}
      </div>
    )
  } else {
    control = <input type={field.type === 'number' ? 'number' : 'text'} min={isQuantityField(field) ? 1 : undefined} step={isQuantityField(field) ? 1 : 'any'} value={stringValue} onChange={event => onChange(event.target.value)} placeholder={field.placeholder} style={inputStyle} />
  }

  return (
    <div style={{ marginBottom: 18 }}>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#0F172A', fontFamily: "'Poppins', system-ui", marginBottom: 8 }}>
        {field.label}{field.isRequired && <span style={{ color: '#DC2626', marginLeft: 3 }}>*</span>}
      </label>
      {control}
      {field.helpText && <div style={{ fontSize: 12, color: '#64748B', marginTop: 6, lineHeight: 1.45 }}>{field.helpText}</div>}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function ProductDetailPage() {
  const shopVat = useShopVat()
  const { slug } = useParams<{ slug: string }>()
  const navigate  = useNavigate()
  const { addItem } = useCart()

  // Fetch the real product from the backend (by slug) whenever the route changes.
  // undefined = loading, null = not in the shop (or the shop can't be reached).
  const [apiProduct, setApiProduct] = useState<CatalogProduct | null | undefined>(undefined)
  const [extras, setExtras] = useState<ProductExtras | null>(null)
  useEffect(() => {
    let live = true
    if (slug) fetchProductExtras(slug).then(x => { if (live) setExtras(x) }).catch(() => { if (live) setExtras(null) })
    return () => { live = false }
  }, [slug])
  useEffect(() => {
    let cancelled = false
    setApiProduct(undefined)
    if (slug) {
      fetchCatalogProduct(slug)
        .then(p => { if (!cancelled) setApiProduct(p) })
        .catch(() => { if (!cancelled) setApiProduct(null) })
    } else {
      setApiProduct(null)
    }
    return () => { cancelled = true }
  }, [slug])

  const copy = COPY[slug ?? ''] ?? DEFAULT_COPY
  const apiImages = (apiProduct?.images ?? []).map(i => catalogImageUrl(i.url)).filter(Boolean)
  const product = {
    ...copy,
    slug: slug ?? '',
    name: apiProduct?.name ?? '',
    category: apiProduct?.category?.name ?? 'Print',
    description: apiProduct?.description ?? '',
    basePrice: Number(apiProduct?.basePrice) || 0,
    images: apiImages.length ? apiImages : copy.images,
    editorTemplate: apiProduct?.editorTemplate ?? null,
  }
  const configFields = useMemo<ConfigField[]>(() => apiProduct ? productPageFields(mapCatalogFields(apiProduct)) : [], [apiProduct])

  const [activeImg, setActiveImg]     = useState(0)
  const [imgErrors, setImgErrors]     = useState<Record<number, boolean>>({})
  const [selections, setSelections]   = useState<ConfigSelections>({})
  const [qty, setQty]                 = useState(1)
  const [notes, setNotes]             = useState('')
  const [formError, setFormError]     = useState('')

  useEffect(() => {
    setSelections(initialSelections(configFields))
    setFormError('')
  }, [configFields])

  // Signed-in customer with a customer type (special rates) → their own price
  const { session } = useAuth()
  const [myRate, setMyRate] = useState<{ group: string; price: number } | null>(null)
  useEffect(() => {
    if (!session?.access_token || !apiProduct?.id) { setMyRate(null); return }
    portal.myPrices(session.access_token).then(r => { const p = r.prices[apiProduct.id]; setMyRate(p && r.group ? { group: r.group.name, price: p.price } : null) }).catch(() => {})
  }, [session, apiProduct?.id])
  const configured = configuredPrice(myRate?.price ?? product.basePrice, configFields, selections, apiProduct?.pricePerPiece)
  const hasConfiguredQuantity = !!apiProduct && hasQuantityField(mapCatalogFields(apiProduct))
  const unitPrice = Math.round(configured * 100) / 100, pieces = hasConfiguredQuantity ? 1 : qty
  const price = money(Math.round(unitPrice * pieces * 100) / 100)

  const editorKey  = product.editorTemplate || undefined
  const designable = !!editorKey
  const fileRef    = useRef<HTMLInputElement>(null)

  const configuredLine = (extraOptions: string[] = []) => ({
    productId: apiProduct?.id,
    slug: product.slug, name: product.name,
    options: [
      ...selectedConfigurationLabels(configFields, selections),
      ...(notes.trim() ? [`Print Notes: ${notes.trim()}`] : []),
      ...extraOptions,
    ],
    unitPrice, qty: pieces,
    selections: selectedFieldValues(configFields, selections),
    note: notes.trim() || undefined,
  })
  const addLine = (file?: { designId: string; artworkName: string }) => addItem({
    ...configuredLine(file && [`Design file: ${file.artworkName}`]), ...file,
    id: `${product.slug}::${file?.designId ?? JSON.stringify(selections)}::${notes.trim()}`, image: product.images[0],
  })

  function validateConfiguration(): boolean {
    const missing = missingRequiredFields(configFields, selections)
    if (missing.length === 0) {
      setFormError('')
      return true
    }
    setFormError(`Please complete: ${missing.map(field => field.label).join(', ')}`)
    return false
  }

  // Designable products: go straight to the editor (→ review → auto-added to cart)
  async function handleDesignIt() {
    if (!validateConfiguration()) return
    navigate(`/editor?design=${await startDesign({ editorTemplate: editorKey }, configuredLine())}`)
  }

  // Non-designable products: pick a file, then add to cart / go to checkout
  function startUpload() {
    if (!validateConfiguration()) return
    fileRef.current?.click()
  }
  function startCheckout() {
    if (!validateConfiguration()) return
    addLine()
    navigate('/cart?checkout=1')
  }
  async function handleFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!ARTWORK_TYPES.split(',').some(t => f.name.toLowerCase().endsWith(t))) return setFormError('Please choose a PDF, PNG, JPG, WebP, TIFF, AI, EPS or ZIP file.')
    if (f.size > ARTWORK_MB * 1024 * 1024) return setFormError(`This file is too big (over ${ARTWORK_MB} MB).`)
    addLine({ designId: await saveArtwork(f), artworkName: f.name })
    navigate('/cart')
  }

  const related = useSimilarProducts([product.slug], 8), fallback = PRODUCT_IMAGE

  if (!apiProduct) return (
    <div className="pdp-wrap" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', textAlign: 'center', color: '#64748B', fontFamily: 'system-ui' }}>
      {apiProduct === undefined ? <p>Loading…</p>
        : <div><h1 style={{ fontFamily: "'Poppins', system-ui", fontSize: 24, color: '#0F172A' }}>We can't show this product</h1><p>It may no longer be in the shop, or the connection failed. Try again, or <Link to="/catalog">see all products</Link>.</p></div>}
    </div>
  )

  return (
    <div style={{ backgroundColor: '#F8FAFC', minHeight: '100vh' }}>

      {/* ── Breadcrumb ── */}
      <div className="pdp-wrap" style={{ paddingTop: 14, paddingBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Link to="/" style={{ fontSize: 13, color: '#64748B', fontFamily: 'system-ui', textDecoration: 'none' }}>Home</Link>
          <span style={{ color: '#CBD5E1' }}>/</span>
          <Link to="/catalog" style={{ fontSize: 13, color: '#64748B', fontFamily: 'system-ui', textDecoration: 'none' }}>All Products</Link>
          <span style={{ color: '#CBD5E1' }}>/</span>
          <span style={{ fontSize: 13, color: '#0F172A', fontFamily: 'system-ui', fontWeight: 600 }}>{product.name}</span>
        </div>
      </div>

      {/* ── Main two-column ── */}
      <div className="pdp-wrap">
        <div className="pdp-main">

          {/* LEFT ── gallery + details + reviews */}
          <div>

            {/* Main image */}
            <div style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#F1F5F9', aspectRatio: '4/3', position: 'relative' }}>
              {product.badge && (
                <div style={{
                  position: 'absolute', top: 14, left: 14, zIndex: 2,
                  backgroundColor: product.badge === 'Popular' ? '#F59E0B' : '#1D4ED8',
                  color: 'white', borderRadius: 6, padding: '4px 12px',
                  fontSize: 12, fontWeight: 700, fontFamily: "'Poppins', system-ui",
                }}>{product.badge}</div>
              )}
              <img
                src={imgErrors[activeImg] ? fallback : product.images[activeImg]}
                alt={product.name}
                onError={() => setImgErrors(p => ({ ...p, [activeImg]: true }))}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </div>

            {/* Thumbnails */}
            <div className="pdp-thumbs">
              {product.images.map((src, i) => (
                <button key={i} onClick={() => setActiveImg(i)} style={{
                  width: 76, height: 66, borderRadius: 10, overflow: 'hidden', border: 'none', padding: 0,
                  outline: `2.5px solid ${i === activeImg ? '#1D4ED8' : 'transparent'}`,
                  outlineOffset: 2, cursor: 'pointer', flexShrink: 0,
                }}>
                  <img src={imgErrors[i] ? fallback : src} alt="" onError={() => setImgErrors(p => ({ ...p, [i]: true }))}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </button>
              ))}
            </div>

            {/* Trust badges */}
            <div style={{ display: 'flex', gap: 10, marginTop: 24, flexWrap: 'wrap' }}>
              {[
                { Icon: ClockIcon, label: '24–48 hr turnaround' },
                { Icon: FileIcon,  label: 'Free PDF proof' },
                { Icon: ShieldIcon,label: 'Quality guaranteed' },
                { Icon: TruckIcon, label: 'Free UAE delivery' },
              ].map(({ Icon, label }) => (
                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 7, backgroundColor: 'white', borderRadius: 8, padding: '8px 14px', border: '1px solid #E2E8F0' }}>
                  <span style={{ color: '#1D4ED8', display: 'flex' }}><Icon /></span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#334155', fontFamily: 'system-ui' }}>{label}</span>
                </div>
              ))}
            </div>

            {/* Product Details */}
            <div style={{ marginTop: 44 }}>
              <h2 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 700, fontSize: 20, color: '#0F172A', marginBottom: 14 }}>
                Get superior results with {product.name.toLowerCase()}
              </h2>
              {product.longDescription.map((para, i) => (
                <p key={i} style={{ fontSize: 15, color: '#334155', fontFamily: 'system-ui', lineHeight: 1.8, marginBottom: 14 }}>{para}</p>
              ))}

              <h3 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 700, fontSize: 15, color: '#0F172A', marginTop: 24, marginBottom: 12 }}>Highlights</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
                {product.highlights.map(h => (
                  <li key={h} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#334155', fontFamily: 'system-ui' }}>
                    <CheckIcon />{h}
                  </li>
                ))}
              </ul>

              {product.careInstructions && (
                <>
                  <h3 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 700, fontSize: 15, color: '#0F172A', marginTop: 28, marginBottom: 10 }}>Care Instructions</h3>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {product.careInstructions.map(c => (
                      <li key={c} style={{ fontSize: 14, color: '#475569', fontFamily: 'system-ui', paddingLeft: 14, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: 0, color: '#CBD5E1' }}>·</span>{c}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <ProductReviews extras={extras} />
          </div>

          {/* RIGHT ── sticky config panel */}
          <div className="pdp-panel">
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E2E8F0', padding: '28px', boxShadow: '0 4px 24px rgba(0,0,0,0.07)' }}>

              <div style={{ fontSize: 11, fontWeight: 700, color: '#1D4ED8', textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: 'system-ui', marginBottom: 6 }}>
                {product.category}
              </div>
              <h1 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 800, fontSize: 24, color: '#0F172A', margin: '0 0 10px', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                {product.name}
              </h1>

              {!!extras?.rating.count && <a href="#reviews" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginBottom: 14, textDecoration: 'none', color: '#64748B', fontSize: 13, fontFamily: 'system-ui' }}><Stars rating={extras.rating.average} />{extras.rating.average.toFixed(1)} ({extras.rating.count})</a>}

              <div style={{ marginBottom: 18 }}>
                <span style={{ fontSize: 30, fontWeight: 800, color: '#0F172A', fontFamily: "'Poppins', system-ui" }}>AED {price}</span>
                <span style={{ fontSize: 13, color: '#64748B', fontFamily: 'system-ui', marginLeft: 8 }}>{vatTag(shopVat)}</span>
                {apiProduct.pricePerPiece && <div style={{ fontSize: 13, color: '#334155', fontFamily: 'system-ui', marginTop: 4 }}>AED {money(configuredPrice(myRate?.price ?? product.basePrice, configFields, selections))} each</div>}
                {myRate && <div style={{ fontSize: 12, color: '#059669', fontWeight: 700, fontFamily: 'system-ui', marginTop: 4 }}>Your {myRate.group} price (catalogue AED {money(product.basePrice)})</div>}
              </div>

              <p style={{ fontSize: 14, color: '#475569', fontFamily: 'system-ui', lineHeight: 1.65, marginBottom: 20, paddingBottom: 18, borderBottom: '1px solid #F1F5F9' }}>
                {product.description}
              </p>

              {/* Fields */}
              {configFields.map(field => (
                <ConfigFieldControl
                  key={field.id}
                  field={field}
                  value={selections[field.id]}
                  onChange={value => {
                    setSelections(previous => ({ ...previous, [field.id]: value }))
                    setFormError('')
                  }}
                />
              ))}

              {/* Qty stepper */}
              {!hasConfiguredQuantity && <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#0F172A', fontFamily: "'Poppins', system-ui", marginBottom: 8 }}>Quantity</label>
                <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid #E2E8F0', borderRadius: 8, overflow: 'hidden', width: 'fit-content' }}>
                  <button aria-label="Fewer" onClick={() => setQty(q => Math.max(1, q - 1))} style={{ width: 40, height: 40, backgroundColor: '#F8FAFC', border: 'none', cursor: 'pointer', fontSize: 20, color: '#0F172A', fontWeight: 700 }}>−</button>
                  <input aria-label="Quantity" inputMode="numeric" value={qty} onChange={e => setQty(Math.min(9999, Math.max(1, parseInt(e.target.value) || 1)))} style={{ width: 64, border: 0, outline: 'none', textAlign: 'center', fontSize: 15, fontWeight: 700, fontFamily: 'system-ui', color: '#0F172A' }} />
                  <button aria-label="More" onClick={() => setQty(q => Math.min(9999, q + 1))} style={{ width: 40, height: 40, backgroundColor: '#F8FAFC', border: 'none', cursor: 'pointer', fontSize: 20, color: '#0F172A', fontWeight: 700 }}>+</button>
                </div>
              </div>}

              {/* Print notes */}
              <div style={{ marginBottom: 22 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#0F172A', fontFamily: "'Poppins', system-ui", marginBottom: 8 }}>
                  Print Notes <span style={{ fontWeight: 400, color: '#94A3B8' }}>(optional)</span>
                </label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                  placeholder="Pantone refs, bleed requirements, special instructions…"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1.5px solid #E2E8F0', fontSize: 13, fontFamily: 'system-ui', color: '#0F172A', resize: 'vertical', outline: 'none', backgroundColor: '#FAFAFA' }} />
              </div>

              {/* CTAs — designable products go to the editor; others upload a file */}
              {formError && (
                <div role="alert" style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13 }}>
                  {formError}
                </div>
              )}
              <input ref={fileRef} type="file" accept={ARTWORK_TYPES} onChange={handleFileChosen} style={{ display: 'none' }} />
              {designable ? (
                <button onClick={handleDesignIt} className="stor-btn-primary" style={{
                  width: '100%', padding: '15px 20px', borderRadius: 10, border: 'none', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  backgroundColor: '#1D4ED8', color: 'white', fontSize: 15, fontWeight: 700, fontFamily: "'Poppins', system-ui", marginBottom: 20,
                }}>
                  <PencilIcon /> Design it — AED {price}
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                  <button onClick={startCheckout} className="stor-btn-primary" style={{
                    width: '100%', padding: '15px 20px', borderRadius: 10, border: 'none', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    backgroundColor: '#1D4ED8', color: 'white', fontSize: 15, fontWeight: 700, fontFamily: "'Poppins', system-ui",
                  }}>
                    Order now — AED {price}
                  </button>
                  <button onClick={startUpload} style={{
                    width: '100%', padding: '13px 20px', borderRadius: 10, border: '2px solid #0F172A', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    backgroundColor: 'transparent', color: '#0F172A', fontSize: 14, fontWeight: 700, fontFamily: "'Poppins', system-ui",
                  }}>
                    <UploadIcon /> Upload design &amp; Add to Cart
                  </button>
                </div>
              )}

              {/* Delivery notice */}
              <div style={{ padding: '13px 16px', backgroundColor: '#F0FDF4', borderRadius: 10, border: '1px solid #BBF7D0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: '#16A34A', display: 'flex' }}><TruckIcon /></span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#16A34A', fontFamily: 'system-ui' }}>Free delivery across UAE</span>
                </div>
                <p style={{ fontSize: 12, color: '#15803D', fontFamily: 'system-ui', margin: '5px 0 0' }}>
                  Estimated: 24–48 hrs after proof approval
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Related Products ── */}
        <div style={{ paddingBottom: 56 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <h2 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 700, fontSize: 20, color: '#0F172A', margin: 0 }}>You may also need</h2>
            <Link to="/catalog" style={{ fontSize: 13, color: '#1D4ED8', fontFamily: 'system-ui', textDecoration: 'none', fontWeight: 600 }}>View all →</Link>
          </div>
          <div className="pdp-hscroll">
            {related.map(p => (
              <div key={p.id} className="pdp-hscroll-card" onClick={() => navigate(`/products/${p.slug}`)}>
                <div style={{ height: 120, backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                  <img src={p.image} alt={p.name} onError={e => { (e.currentTarget as HTMLImageElement).src = fallback }}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </div>
                <div style={{ padding: '12px 14px' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', fontFamily: 'system-ui', marginBottom: 3 }}>{p.name}</div>
                  <div style={{ fontSize: 12, color: '#1D4ED8', fontFamily: 'system-ui', fontWeight: 600 }}>From AED {money(p.basePrice)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Design it for you banner ── */}
        <div style={{
          borderRadius: 20, overflow: 'hidden', marginBottom: 56,
          background: 'linear-gradient(135deg, #1E3A8A 0%, #1D4ED8 60%, #3B82F6 100%)',
          padding: '40px 48px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 32,
        }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#93C5FD', textTransform: 'uppercase', letterSpacing: '0.1em', fontFamily: 'system-ui', marginBottom: 10 }}>Professional Design Service</div>
            <h2 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 800, fontSize: 26, color: 'white', margin: '0 0 12px', lineHeight: 1.2 }}>
              Let us design it for you
            </h2>
            <p style={{ fontSize: 15, color: '#BFDBFE', fontFamily: 'system-ui', lineHeight: 1.7, margin: '0 0 24px', maxWidth: 480 }}>
              Our expert designers will craft a print-ready design tailored to your brand. Share your brief, logo, and colors — we handle the rest, from first concept to final files.
            </p>
            <button onClick={() => navigate('/contact')} style={{
              padding: '13px 28px', borderRadius: 10, border: '2px solid white', cursor: 'pointer',
              backgroundColor: 'white', color: '#1D4ED8',
              fontSize: 14, fontWeight: 700, fontFamily: "'Poppins', system-ui",
            }}>
              Find out more
            </button>
          </div>
          <div style={{ flexShrink: 0, width: 100, height: 100, borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </div>
        </div>

        {/* ── FAQ (written in the admin panel) ── */}
        {!!extras?.faqs.length && <div style={{ paddingBottom: 72 }}>
          <h2 style={{ fontFamily: "'Poppins', system-ui", fontWeight: 700, fontSize: 20, color: '#0F172A', marginBottom: 20, marginTop: 0 }}>Frequently asked questions</h2>
          <div style={{ backgroundColor: 'white', borderRadius: 14, border: '1px solid #E2E8F0', padding: '0 24px' }}>
            {extras.faqs.map(f => <FaqItem key={f.id} q={f.question} a={f.answer} />)}
          </div>
        </div>}
      </div>
    </div>
  )
}
