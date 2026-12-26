import { useEffect, useState } from 'react'
import { catalogImageUrl, fetchCatalog, type CatalogProduct } from '../../lib/api'

export const PRODUCT_IMAGE = 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=600&h=380&q=80&auto=format&fit=crop'
export interface ShopProduct { id: string; slug: string; name: string; category: string; basePrice: number; description: string; image: string; badge?: string }

export const toShopProduct = (r: CatalogProduct): ShopProduct => ({
  id: r.id, slug: r.slug, name: r.name, category: r.category?.name ?? 'Print', basePrice: Number(r.basePrice) || 0, description: r.description ?? '',
  image: catalogImageUrl((r.images.find(i => i.isMain) ?? r.images[0])?.url) || PRODUCT_IMAGE,
})

// Other products of the shop: the same category first
export function useSimilarProducts(slugs: string[], max: number) {
  const [all, setAll] = useState<ShopProduct[]>([])
  useEffect(() => { let live = true; fetchCatalog().then(rows => { if (live) setAll(rows.map(toShopProduct)) }).catch(() => {}); return () => { live = false } }, [])
  const mine = new Set(all.filter(p => slugs.includes(p.slug)).map(p => p.category)), rest = all.filter(p => !slugs.includes(p.slug))
  return [...rest.filter(p => mine.has(p.category)), ...rest.filter(p => !mine.has(p.category))].slice(0, max)
}

// Prices include fils when there are any: a 10% discount on AED 49 is AED 44.10, not 44
export const money = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2))
