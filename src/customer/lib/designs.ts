import { uploadCustomerFile, type CatalogProduct } from '../../lib/api'
import { buildTemplate } from '../../shared/components/product-editor/templates'
import { renderZone, toPng } from '../../shared/components/product-editor/render'
import type { EditorState } from '../../shared/components/product-editor/types'
import type { CartItem } from '../../context/CartContext'

// A design made in the browser. It holds print-size pictures, far too big for localStorage,
// so it lives in IndexedDB (like a file picked for upload) until the order is placed and its files are sent with the order.
export interface Design {
  id: string
  templateKey: string
  line: Omit<CartItem, 'id' | 'image'> | null   // what was picked on the product page
  state: EditorState | null
  sides: Array<{ label: string; width: number; height: number; file: Blob; name?: string }>
  thumb: string
}

const memory = new Map<string, Design>()
function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('mpw_designs', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('designs', { keyPath: 'id' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('designs', mode), request = work(tx.objectStore('designs'))
      tx.oncomplete = () => { db.close(); resolve(request.result) }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

// Private windows can refuse storage; the design then lasts until the page is reloaded
export async function saveDesign(d: Design) { memory.set(d.id, d); await store('readwrite', s => s.put(d)).catch(() => {}) }
export async function getDesign(id: string): Promise<Design | null> { return memory.get(id) ?? await store<Design>('readonly', s => s.get(id)).catch(() => null) ?? null }
export function removeDesign(id: string) { memory.delete(id); store('readwrite', s => s.delete(id)).catch(() => {}) }

export async function startDesign(product: Pick<CatalogProduct, 'editorTemplate'>, line: Design['line']) {
  const design: Design = { id: crypto.randomUUID(), templateKey: product.editorTemplate!, line, state: null, sides: [], thumb: '' }
  await saveDesign(design)
  return design.id
}

// The customer's own file, picked on the product page before signing in
export async function saveArtwork(file: File) {
  const id = crypto.randomUUID()
  await saveDesign({ id, templateKey: '', line: null, state: null, sides: [{ label: file.name, width: 0, height: 0, file, name: file.name }], thumb: '' })
  return id
}

export async function finishDesign(design: Design, state: EditorState) {
  const template = buildTemplate(design.templateKey, design.line?.options)
  const sides: Design['sides'] = []
  let thumb = ''
  for (const zone of template.zones) {        // one at a time: these pictures are big
    const canvas = await renderZone(template, zone, state)
    if (!thumb) {
      const small = document.createElement('canvas'), k = 240 / Math.max(canvas.width, canvas.height)
      small.width = Math.max(1, Math.round(canvas.width * k)); small.height = Math.max(1, Math.round(canvas.height * k))
      small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
      thumb = small.toDataURL('image/png')
    }
    sides.push({ label: zone.label, width: zone.width, height: zone.height, file: await toPng(canvas) })
  }
  await saveDesign({ ...design, state, sides, thumb })
}

// Sends each side as an artwork file; the returned tokens go with the order line
export async function uploadDesign(design: Design, name: string, accessToken: string) {
  const tokens: string[] = []
  for (const side of design.sides) {
    const filename = side.name ?? `${name}-${side.label}-${side.width}x${side.height}mm.png`.replace(/[^\w.-]+/g, '-').toLowerCase()
    tokens.push((await uploadCustomerFile(new File([side.file], filename, { type: side.file.type || 'application/octet-stream' }), accessToken)).token)
  }
  return tokens
}
