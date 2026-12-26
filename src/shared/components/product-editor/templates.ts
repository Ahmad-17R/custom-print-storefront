import type { CanvasShape, ProductTemplate, TemplateZone } from './types'

// One entry per kind of product the design tool can open. Sizes are the finished size in mm;
// buildTemplate() below adjusts them to the size, sides and shape the customer picked.
interface Base {
  label: string; width: number; height: number; safety: number
  sides?: string[]               // sides to start with (default: one, "Front")
  canvasShape?: CanvasShape
  cornerRadius?: number
  fullWrap?: [number, number]    // size used when "Full wrap" is picked
  bleed?: number
}

const CARD = { width: 90, height: 54, safety: 3, sides: ['Front', 'Back'] }

export const TEMPLATES: Record<string, Base> = {
  business_card:         { ...CARD, label: 'Business Card' },
  business_card_rounded: { ...CARD, label: 'Business Card (rounded corners)', canvasShape: 'rounded', cornerRadius: 4 },
  business_card_square:  { ...CARD, label: 'Business Card (square)', width: 64, height: 64 },
  business_card_circle:  { ...CARD, label: 'Business Card (circle)', width: 64, height: 64, canvasShape: 'circle' },
  business_card_oval:    { ...CARD, label: 'Business Card (oval)', canvasShape: 'oval' },
  letterhead:            { label: 'Letterhead', width: 210, height: 297, safety: 5 },
  pen:                   { label: 'Pen', width: 55, height: 7, safety: 0.5, bleed: 0, sides: ['Barrel'] },
  flyer:                 { label: 'Flyer', width: 148, height: 210, safety: 4, sides: ['Front', 'Back'] },
  brochure:              { label: 'Brochure', width: 297, height: 210, safety: 4, sides: ['Outside', 'Inside'] },
  envelope:              { label: 'Envelope', width: 220, height: 110, safety: 5, bleed: 0 },
  presentation_folder:   { label: 'Presentation Folder', width: 220, height: 307, safety: 5, sides: ['Front', 'Back'] },
  notebook:              { label: 'Notebook Cover', width: 148, height: 210, safety: 5, sides: ['Front', 'Back'] },
  poster:                { label: 'Poster', width: 297, height: 420, safety: 8 },
  rollup_banner:         { label: 'Roll-Up Banner', width: 850, height: 2000, safety: 40, bleed: 0 },
  sticker:               { label: 'Sticker', width: 50, height: 50, safety: 1, bleed: 2 },
  table_tent:            { label: 'Table Tent', width: 148, height: 210, safety: 4, sides: ['Front', 'Back'] },
  stamp:                 { label: 'Stamp', width: 58, height: 22, safety: 0.5, bleed: 0, sides: ['Stamp'] },
  mug:                   { label: 'Mug', width: 80, height: 85, safety: 3, bleed: 0, fullWrap: [200, 85] },
  tshirt:                { label: 'T-Shirt Print', width: 280, height: 350, safety: 5, bleed: 0 },
  tote_bag:              { label: 'Tote Bag Print', width: 250, height: 280, safety: 5, bleed: 0 },
  cap:                   { label: 'Cap Front', width: 110, height: 55, safety: 3, bleed: 0 },
  lanyard:               { label: 'Lanyard (repeating pattern)', width: 200, height: 20, safety: 1, bleed: 0 },
}

const PAPER: Record<string, [number, number]> = {
  A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
  DL: [99, 210], LETTER: [216, 279],
}

// "Size: Standard (85×55mm)", "Size: A5 Half Page", "Size: 85×200cm", "Size: 50mm" → mm
function sizeOf(value: string): [number, number] | null {
  const dims = value.match(/(\d+(?:\.\d+)?)\s*[×x*]\s*(\d+(?:\.\d+)?)(?!\s*[×x*]\s*\d)\s*(mm|cm)/i)
  if (dims) { const k = dims[3].toLowerCase() === 'cm' ? 10 : 1; return [Number(dims[1]) * k, Number(dims[2]) * k] }
  const paper = value.match(/\b(A[0-6]|DL|Letter)\b/i)
  if (paper) return PAPER[paper[1].toUpperCase()]
  const one = value.match(/(\d+(?:\.\d+)?)\s*(mm|cm)/i)
  if (one) { const n = Number(one[1]) * (one[2].toLowerCase() === 'cm' ? 10 : 1); return [n, n] }
  return null
}

const MAX_PIXELS = 16e6      // some phones refuse to make a bigger picture
const zoneId = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_')

// options: the customer's choices as "Field: value" labels
export function buildTemplate(key: string, options: string[] = []): ProductTemplate {
  const base = TEMPLATES[key] ?? TEMPLATES.business_card
  let { width, height, canvasShape = 'rectangle' as CanvasShape } = base
  let sides = base.sides ?? ['Front']
  const back = sides[1] ?? 'Back'
  let folds = key === 'brochure' ? 2 : 0

  for (const option of options) {
    const at = option.indexOf(':')
    const field = option.slice(0, at).toLowerCase(), value = option.slice(at + 1).trim()
    if (at < 0) continue
    if (/size|dimension/.test(field)) {
      const size = sizeOf(value)
      if (size) [width, height] = (size[0] > size[1]) === (width > height) ? size : [size[1], size[0]]
    } else if (/width/.test(field) && key === 'lanyard') height = sizeOf(value)?.[1] ?? height
    else if (/shape/.test(field)) {
      if (/circle|round/i.test(value)) canvasShape = 'circle'
      else if (/oval/i.test(value)) canvasShape = 'oval'
      else if (/rectangle/i.test(value) && width === height) height = Math.round(width * 2 / 3)
    } else if (/corner/.test(field) && /round/i.test(value)) canvasShape = 'rounded'
    else if (/fold/.test(field)) folds = /bi-?fold/i.test(value) ? 1 : 2
    else if (/side|location|area|wrap/.test(field)) {
      if (/full wrap/i.test(value) && base.fullWrap) [width, height] = base.fullWrap
      else if (/chest/i.test(value)) { [width, height] = [100, 100]; sides = ['Left chest'] }
      else if (/double|both|two|&|full wrap/i.test(value)) sides = [sides[0], back]
      else if (/^back/i.test(value)) sides = [back]
      else if (/single|one|only/i.test(value)) sides = [sides[0]]
    }
  }

  const bleed = base.bleed ?? 3, longest = Math.max(width, height)
  const zones: TemplateZone[] = sides.map(label => ({ id: zoneId(label), label, width, height, bleed, safety: base.safety }))
  return {
    label: base.label, canvasShape, cornerRadius: base.cornerRadius ?? 4, zones, folds,
    dpi: Math.min(300, Math.floor(25.4 * Math.sqrt(MAX_PIXELS / (width * height)))),
    pxPerMm: Math.min(1200, Math.max(480, longest * 4)) / longest,
  }
}
