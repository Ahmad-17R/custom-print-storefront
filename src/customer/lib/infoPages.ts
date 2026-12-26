import { useEffect, useState } from 'react'
import { fetchStorefront, type InfoPageKey, type StorefrontSettings } from '../../lib/api'

export const INFO_TITLES: Record<InfoPageKey, string> = {
  about: 'About us', shipping: 'Shipping & delivery', faq: 'Questions & answers', files: 'File specifications',
  privacy: 'Privacy policy', terms: 'Terms of service', refund: 'Refund policy',
}

// The shop's own texts (Admin → Storefront). `has` tells which pages are written: only those get a link.
export function useInfoPages() {
  const [shop, setShop] = useState<StorefrontSettings | null>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let cancelled = false
    fetchStorefront().then(s => { if (!cancelled) setShop(s) }).catch(() => {}).finally(() => { if (!cancelled) setLoaded(true) })
    return () => { cancelled = true }
  }, [])
  const text = (key: InfoPageKey) => shop?.pages?.[key]?.trim() ?? ''
  const links = (...keys: InfoPageKey[]) => keys.filter(k => text(k)).map(k => ({ label: INFO_TITLES[k], href: `/info/${k}` }))
  return { shop, loaded, text, has: (key: InfoPageKey) => !!text(key), links }
}
