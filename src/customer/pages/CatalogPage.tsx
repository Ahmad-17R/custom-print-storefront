import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchCatalog } from '../../lib/api'
import { money, PRODUCT_IMAGE, toShopProduct, type ShopProduct } from '../lib/shopProducts'

// Preferred tab order for the known catalog categories; any other category the
// admin creates is appended alphabetically. The actual tab list is derived from
// the live products at runtime (see `categories` below) so it never desyncs.
const CATEGORY_ORDER = ['Business Cards', 'Stationery', 'Marketing', 'Packaging', 'Signage', 'Apparel & Gifts']

function ProductCard({ product }: { product: ShopProduct }) {
  const [hovered, setHovered] = useState(false)
  const [src, setSrc] = useState(product.image)

  return (
    <Link to={`/products/${product.slug}`} style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', height: '100%' }}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div style={{
        backgroundColor: 'white', borderRadius: 12, overflow: 'hidden', height: '100%',
        border: `1.5px solid ${hovered ? '#1D4ED8' : '#E2E8F0'}`,
        transition: 'all 0.2s ease',
        transform: hovered ? 'translateY(-4px)' : 'none',
        boxShadow: hovered ? '0 12px 32px rgba(29,78,216,0.12)' : '0 1px 4px rgba(0,0,0,0.06)',
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Image */}
        <div style={{ height: 190, position: 'relative', overflow: 'hidden', flexShrink: 0, backgroundColor: '#F1F5F9' }}>
          <img src={src} alt={product.name}
            onError={() => { if (src !== PRODUCT_IMAGE) setSrc(PRODUCT_IMAGE) }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s ease', transform: hovered ? 'scale(1.05)' : 'scale(1)', display: 'block' }}
          />
          {product.badge && (
            <div style={{
              position: 'absolute', top: 12, left: 12,
              backgroundColor: product.badge === 'New' ? '#10B981' : '#1D4ED8',
              color: 'white', borderRadius: 5, padding: '3px 10px',
              fontSize: 11, fontWeight: 700, fontFamily: 'system-ui',
            }}>{product.badge}</div>
          )}
        </div>

        {/* Info */}
        <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#1D4ED8', textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: 'system-ui', marginBottom: 5 }}>
            {product.category}
          </div>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', fontFamily: "'Poppins', system-ui", margin: '0 0 6px' }}>
            {product.name}
          </h3>
          <p style={{ fontSize: 12, color: '#64748B', fontFamily: 'system-ui', lineHeight: 1.55, margin: '0 0 12px', flex: 1 }}>
            {product.description}
          </p>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', fontFamily: "'Poppins', system-ui" }}>
              From AED {money(product.basePrice)}
            </span>
            <span style={{
              fontSize: 12, fontWeight: 700, color: hovered ? 'white' : '#1D4ED8',
              fontFamily: 'system-ui', backgroundColor: hovered ? '#1D4ED8' : '#EFF6FF',
              padding: '4px 10px', borderRadius: 5, transition: 'all 0.15s ease',
            }}>
              Order →
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}

export function CatalogPage() {
  const [searchParams] = useSearchParams()
  const [activeCategory, setActiveCategory] = useState(searchParams.get('category') ?? 'All')
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  // Live catalog from the backend — shows ONLY real products managed in the admin.
  const [products, setProducts] = useState<ShopProduct[]>([])
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchCatalog()
      .then(rows => {
        if (cancelled) return
        setProducts(rows.map(toShopProduct))
      })
      .catch(() => { if (!cancelled) setProducts([]) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  // Tabs derive from the categories actually present in the catalog: known ones
  // keep the curated order, unknown (admin-added) ones are appended alphabetically.
  const categories = useMemo(() => {
    const present = Array.from(new Set(products.map(p => p.category).filter(Boolean)))
    const known = CATEGORY_ORDER.filter(c => present.includes(c))
    const extra = present.filter(c => !CATEGORY_ORDER.includes(c)).sort()
    return ['All', ...known, ...extra]
  }, [products])

  // Follow the ?category= and ?q= query params (home nav strip + search bar).
  useEffect(() => {
    const cat = searchParams.get('category')
    if (cat) setActiveCategory(cat)
    const query = searchParams.get('q')
    if (query !== null) setSearch(query)
  }, [searchParams])

  // If the active tab's category disappears (e.g. catalog reload), fall back to All.
  // Guard on !loading so we don't clobber a ?category= selection before products arrive.
  useEffect(() => {
    if (!loading && activeCategory !== 'All' && !categories.includes(activeCategory)) setActiveCategory('All')
  }, [categories, activeCategory, loading])

  const filtered = products.filter(p => {
    const matchCat = activeCategory === 'All' || p.category === activeCategory
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
                        p.description.toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  })

  // Infinite scroll: render in pages so the grid scales to large catalogs.
  const PAGE = 24
  const [visibleCount, setVisibleCount] = useState(PAGE)
  useEffect(() => { setVisibleCount(PAGE) }, [activeCategory, search])
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const hasMore = visibleCount < filtered.length
  useEffect(() => {
    if (!hasMore) return
    const el = sentinelRef.current
    if (!el) return
    const io = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) setVisibleCount(c => c + PAGE)
    }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, filtered.length])
  const visible = filtered.slice(0, visibleCount)

  const font = "'Poppins', system-ui, sans-serif"

  return (
    <div style={{ backgroundColor: '#F8FAFC', minHeight: '100vh', fontFamily: font }}>

      {/* Page header — matches homepage section style */}
      <div style={{ backgroundColor: 'white', borderBottom: '1px solid #E2E8F0', padding: '32px 44px 0' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap', marginBottom: 24 }}>
          <div>
            <p style={{ fontSize: 12, fontWeight: 600, color: '#1D4ED8', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 6px' }}>
              All Products
            </p>
            <h1 style={{ fontFamily: font, fontWeight: 800, fontSize: 28, color: '#0F172A', margin: 0, letterSpacing: '-0.02em' }}>
              Print Products
            </h1>
            <p style={{ fontSize: 14, color: '#64748B', margin: '6px 0 0', fontFamily: 'system-ui' }}>
              {products.length} products · UAE studio · 24–48 hr turnaround
            </p>
          </div>
          {/* Search */}
          <div style={{ position: 'relative', width: 280 }}>
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
              <circle cx="8" cy="8" r="5.5" stroke="#94A3B8" strokeWidth="1.5"/>
              <path d="M12.5 12.5L16 16" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products…"
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 14px 10px 36px', borderRadius: 12, border: '1.5px solid #E2E8F0', fontSize: 14, fontFamily: 'system-ui', outline: 'none', background: '#F8FAFC', color: '#0F172A' }}
              onFocus={e => (e.currentTarget.style.borderColor = '#1D4ED8')}
              onBlur={e => (e.currentTarget.style.borderColor = '#E2E8F0')}
            />
          </div>
        </div>

        {/* Category tabs */}
        <div style={{ display: 'flex', gap: 0, overflowX: 'auto', scrollbarWidth: 'none' }}>
          {categories.map(cat => (
            <button key={cat} onClick={() => setActiveCategory(cat)} style={{
              padding: '12px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
              fontSize: 13, fontWeight: 600, fontFamily: 'system-ui', whiteSpace: 'nowrap',
              color: activeCategory === cat ? '#1D4ED8' : '#64748B',
              borderBottom: `2px solid ${activeCategory === cat ? '#1D4ED8' : 'transparent'}`,
              transition: 'color 0.15s, border-color 0.15s',
            }}>
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div style={{ padding: '28px 44px 44px' }}>
        <p style={{ fontSize: 13, color: '#94A3B8', fontFamily: 'system-ui', marginBottom: 20 }}>
          {filtered.length} product{filtered.length !== 1 ? 's' : ''}
          {activeCategory !== 'All' ? ` in ${activeCategory}` : ''}
          {search ? ` matching "${search}"` : ''}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 20 }}>
          {visible.map(p => <ProductCard key={p.id} product={p} />)}
        </div>
        {hasMore && (
          <div ref={sentinelRef} style={{ display: 'flex', justifyContent: 'center', padding: '28px 0' }}>
            <button onClick={() => setVisibleCount(c => c + PAGE)}
              style={{ padding: '10px 22px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#fff', color: '#334155', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'system-ui' }}>
              Load more ({filtered.length - visibleCount} more)
            </button>
          </div>
        )}
        {loading && products.length === 0 && (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#94A3B8', fontFamily: 'system-ui' }}>Loading products…</div>
        )}
        {!loading && filtered.length === 0 && (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#64748B', fontFamily: 'system-ui' }}>
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" style={{ marginBottom: 12, opacity: 0.4 }}>
              <circle cx="22" cy="22" r="14" stroke="#64748B" strokeWidth="2.5"/>
              <path d="M33 33L43 43" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round"/>
            </svg>
            <p style={{ fontWeight: 600 }}>{search ? `No products match "${search}"` : 'No products available yet'}</p>
            {!search && <p style={{ fontSize: 13, marginTop: 4 }}>Products added in the admin panel will appear here.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
