import type { EditorState, GradientConfig, ImageLayer, Layer, ProductTemplate, TemplateZone } from './types'

// Draws one side of a design at print resolution, matching what the editor shows on screen.

function gradient(ctx: CanvasRenderingContext2D, g: GradientConfig, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h / 2
  let fill: CanvasGradient
  if (g.type === 'radial') fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) / 2)
  else {
    // Same line a CSS linear-gradient(angle) runs along
    const a = g.angle * Math.PI / 180, half = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2
    fill = ctx.createLinearGradient(cx - Math.sin(a) * half, cy + Math.cos(a) * half, cx + Math.sin(a) * half, cy - Math.cos(a) * half)
  }
  g.stops.forEach(s => fill.addColorStop(s.position / 100, s.color))
  return fill
}

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('One of your pictures could not be read. Remove it and add it again.'))
  img.src = src
})

function drawPicture(ctx: CanvasRenderingContext2D, l: ImageLayer, img: HTMLImageElement, w: number, h: number) {
  ctx.scale(l.flipH ? -1 : 1, l.flipV ? -1 : 1)
  ctx.beginPath()
  ctx.roundRect(-w / 2, -h / 2, w, h, { x: w * l.borderRadius / 100, y: h * l.borderRadius / 100 })
  ctx.clip()
  const k = (l.objectFit === 'cover' ? Math.max : Math.min)(w / img.width, h / img.height)
  ctx.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k)
}

function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, k: number, pictures: Map<string, HTMLImageElement>) {
  const w = l.w * k, h = l.h * k
  ctx.save()
  ctx.globalAlpha = l.opacity
  ctx.translate((l.x + l.w / 2) * k, (l.y + l.h / 2) * k)
  ctx.rotate(l.rotation * Math.PI / 180)
  if (l.type === 'image') drawPicture(ctx, l, pictures.get(l.src)!, w, h)
  else if (l.type === 'shape') {
    ctx.fillStyle = l.gradient ? gradient(ctx, l.gradient, -w / 2, -h / 2, w, h) : l.fill
    ctx.beginPath()
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(l.borderRadius * k, w / 2, h / 2))
    ctx.fill()
  } else {
    const size = l.fontSize * k, edge = w / 2 - 4 * k     // the box has 4px of space at each side
    ctx.font = `${l.fontStyle} ${l.fontWeight} ${size}px ${l.fontFamily}`
    ctx.fillStyle = l.color
    ctx.textAlign = l.textAlign
    ctx.textBaseline = 'middle'
    const x = l.textAlign === 'center' ? 0 : l.textAlign === 'right' ? edge : -edge
    ctx.fillText(l.text, x, 0)
    if (l.textDecoration === 'underline') {
      const tw = ctx.measureText(l.text).width
      ctx.fillRect(l.textAlign === 'center' ? -tw / 2 : l.textAlign === 'right' ? x - tw : x, size * 0.45, tw, Math.max(1, size * 0.07))
    }
  }
  ctx.restore()
}

export async function renderZone(template: ProductTemplate, zone: TemplateZone, state: EditorState): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(zone.width * template.dpi / 25.4)
  canvas.height = Math.round(zone.height * template.dpi / 25.4)
  const { width: W, height: H } = canvas, ctx = canvas.getContext('2d')!
  const k = W / (zone.width * template.pxPerMm)      // screen px → print px
  const layers = (state.layers[zone.id] ?? []).filter(l => l.visible).sort((a, b) => a.z - b.z)
  const pictures = new Map<string, HTMLImageElement>()
  await Promise.all([document.fonts.ready, ...layers.filter(l => l.type === 'image').map(async l => { pictures.set(l.src, await load(l.src)) })])

  ctx.beginPath()
  if (template.canvasShape === 'circle' || template.canvasShape === 'oval') ctx.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2)
  else ctx.roundRect(0, 0, W, H, template.canvasShape === 'rounded' ? template.cornerRadius * template.dpi / 25.4 : 0)
  ctx.clip()

  const g = state.bgGradient[zone.id], picture = state.bgImage[zone.id]
  ctx.fillStyle = g ? gradient(ctx, g, 0, 0, W, H) : state.bg[zone.id] ?? '#ffffff'
  ctx.fillRect(0, 0, W, H)
  if (picture) {
    const img = await load(picture), t = state.bgTransform[zone.id] ?? { scale: 100, offsetX: 50, offsetY: 50 }
    const w = W * t.scale / 100, h = img.height / img.width * w
    ctx.drawImage(img, (W - w) * t.offsetX / 100, (H - h) * t.offsetY / 100, w, h)
  }
  for (const l of layers) drawLayer(ctx, l, k, pictures)
  return canvas
}

export const toPng = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob(b => b ? resolve(b) : reject(new Error('The design could not be turned into a picture.')), 'image/png'))
