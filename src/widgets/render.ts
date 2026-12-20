/**
 * Zeichnet Startbildschirm-Widgets als PNG (Canvas). Das native Widget zeigt nur das Bild,
 * daher kommen neue Inhalte per Live-Update. Größen: klein 2×2, mittel 4×2, groß 4×4.
 */
export type WSize = 'small' | 'medium' | 'large'
export const PX: Record<WSize, [number, number]> = { small: [400, 400], medium: [800, 400], large: [800, 800] }

export type Art = 'wreath' | 'shield' | 'moon' | 'sun' | 'cross' | 'star' | 'flame' | 'wheat' | 'mountain' | 'heart' | 'battery' | 'lumo'

export interface Ring {
  p: number | null
  color: string
  text: string
  label?: string
}

export interface Spec {
  accent: string
  /** Hintergrundstimmung */
  bg?: 'plain' | 'night' | 'dawn' | 'dusk' | 'glow'
  label: string
  big?: string
  unit?: string
  sub?: string
  sub2?: string
  rings?: Ring[]
  spark?: { v: (number | null)[]; color: string }
  bar?: { p: number; color: string }
  quote?: { t: string; ref: string }
  rows?: [string, string][]
  art?: Art
  artN?: number
  /** Zeitleiste: Farben je Zelle, optional Markierung 0..1 */
  timeline?: { cells: string[]; mark?: number; ticks?: string[] }
}

const SANS = 'system-ui, -apple-system, Roboto, "Segoe UI", sans-serif'
const SERIF = '"Noto Serif", Georgia, serif'
const TXT = '#F2F4F7'
const LBL = '#B4C0D8'

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

function background(c: CanvasRenderingContext2D, w: number, h: number, s: Spec) {
  rr(c, 0, 0, w, h, 44)
  c.save()
  c.clip()
  const g = c.createLinearGradient(0, 0, w, h)
  const bg = s.bg ?? 'plain'
  const stops: Record<string, [string, string]> = {
    plain: ['#2A3F6B', '#16223D'],
    night: ['#23305E', '#111A36'],
    dawn: ['#5A3F6E', '#2A3560'],
    dusk: ['#45306A', '#1C2448'],
    glow: ['#334C80', '#1A2746'],
  }
  g.addColorStop(0, stops[bg][0])
  g.addColorStop(1, stops[bg][1])
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const rg = c.createRadialGradient(w * 0.85, 0, 0, w * 0.85, 0, Math.max(w, h) * 0.8)
  rg.addColorStop(0, s.accent + '66')
  rg.addColorStop(1, s.accent + '00')
  c.fillStyle = rg
  c.fillRect(0, 0, w, h)
  if (bg === 'night' || bg === 'dusk') {
    c.fillStyle = '#ffffff'
    for (let i = 0; i < 26; i++) {
      const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * w
      const y = (Math.sin(i * 37.3) * 0.5 + 0.5) * h * 0.6
      c.globalAlpha = 0.15 + (i % 5) * 0.08
      c.beginPath()
      c.arc(x, y, 1.2 + (i % 3) * 0.6, 0, Math.PI * 2)
      c.fill()
    }
    c.globalAlpha = 1
  }
  c.restore()
}

function wrap(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w
    if (c.measureText(t).width > maxW && cur) {
      lines.push(cur)
      cur = w
    } else cur = t
  }
  if (cur) lines.push(cur)
  return lines
}

/** Text in Box einpassen: Schrift verkleinern bis es passt, sonst kürzen */
function fitText(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, font: (px: number) => string, max: number, min: number, color: string, lh = 1.28) {
  let px = max
  let lines: string[] = []
  for (; px >= min; px -= 2) {
    c.font = font(px)
    lines = wrap(c, text, w)
    if (lines.length * px * lh <= h) break
  }
  const maxLines = Math.max(1, Math.floor(h / (px * lh)))
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines)
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + ' …'
  }
  c.fillStyle = color
  c.textBaseline = 'top'
  lines.forEach((l, i) => c.fillText(l, x, y + i * px * lh))
  return lines.length * px * lh
}

function ring(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, lw: number, g: Ring) {
  c.lineCap = 'round'
  c.lineWidth = lw
  c.strokeStyle = '#ffffff1f'
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.stroke()
  if (g.p != null) {
    c.strokeStyle = g.color
    c.shadowColor = g.color
    c.shadowBlur = lw
    c.beginPath()
    c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, Math.min(1, g.p)))
    c.stroke()
    c.shadowBlur = 0
  }
  c.fillStyle = TXT
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `700 ${Math.round(r * 0.62)}px ${SANS}`
  c.fillText(g.text, cx, cy + (g.label ? -r * 0.08 : 0))
  if (g.label) {
    c.fillStyle = LBL
    c.font = `600 ${Math.round(r * 0.24)}px ${SANS}`
    c.fillText(g.label.toUpperCase(), cx, cy + r * 0.42)
  }
  c.textAlign = 'left'
}

function spark(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: NonNullable<Spec['spark']>) {
  const v = s.v.filter((n): n is number => n != null)
  if (v.length < 2) return
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const pts = s.v.map((n, i) => (n == null ? null : [x + (i / (s.v.length - 1)) * w, y + h - ((n - lo) / (hi - lo || 1)) * h] as const)).filter((p): p is readonly [number, number] => p != null)
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, s.color + '55')
  g.addColorStop(1, s.color + '00')
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.lineTo(pts.at(-1)![0], y + h)
  c.lineTo(pts[0][0], y + h)
  c.closePath()
  c.fillStyle = g
  c.fill()
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.strokeStyle = s.color
  c.lineWidth = 5
  c.lineJoin = 'round'
  c.stroke()
  const [lx, ly] = pts.at(-1)!
  c.fillStyle = s.color
  c.beginPath()
  c.arc(lx, ly, 8, 0, Math.PI * 2)
  c.fill()
}

function bar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: NonNullable<Spec['bar']>) {
  rr(c, x, y, w, h, h / 2)
  c.fillStyle = '#ffffff1f'
  c.fill()
  rr(c, x, y, Math.max(h, w * Math.min(1, b.p)), h, h / 2)
  c.fillStyle = b.color
  c.fill()
}

function timeline(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: NonNullable<Spec['timeline']>) {
  c.save()
  rr(c, x, y, w, h, h / 2)
  c.clip()
  const cw = w / t.cells.length
  t.cells.forEach((col, i) => {
    c.fillStyle = col
    c.fillRect(x + i * cw, y, cw + 1, h)
  })
  c.restore()
  if (t.mark != null) {
    c.fillStyle = '#fff'
    c.fillRect(x + t.mark * w - 3, y - 6, 6, h + 12)
  }
  if (t.ticks) {
    c.fillStyle = LBL
    c.font = `500 22px ${SANS}`
    c.textBaseline = 'top'
    t.ticks.forEach((tk, i) => {
      const tx = x + (i / (t.ticks!.length - 1)) * w
      c.textAlign = i === 0 ? 'left' : i === t.ticks!.length - 1 ? 'right' : 'center'
      c.fillText(tk, tx, y + h + 8)
    })
    c.textAlign = 'left'
  }
}

/* ------------------------------- Bilder ------------------------------- */

function art(c: CanvasRenderingContext2D, a: Art, cx: number, cy: number, s: number, color: string, n = 0) {
  c.save()
  c.translate(cx, cy)
  c.scale(s / 100, s / 100)
  const glow = (col: string, r: number) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, col + '66')
    g.addColorStop(1, col + '00')
    c.fillStyle = g
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fill()
  }
  switch (a) {
    case 'wreath': {
      c.fillStyle = '#2F5D3A'
      c.beginPath()
      c.ellipse(0, 28, 50, 13, 0, 0, Math.PI * 2)
      c.fill()
      for (let i = 0; i < 18; i++) {
        const t = (i / 18) * Math.PI * 2
        c.fillStyle = i % 2 ? '#3F7A4C' : '#26503A'
        c.beginPath()
        c.ellipse(Math.cos(t) * 44, 28 + Math.sin(t) * 11, 9, 4, t, 0, Math.PI * 2)
        c.fill()
      }
      ;[-34, -12, 12, 34].forEach((x, i) => {
        const top = -8 - (i % 2) * 5
        c.fillStyle = '#8E6FC4'
        c.fillRect(x - 6, top, 12, 34 - top)
        if (i < n) {
          c.save()
          c.translate(x, top - 9)
          glow('#FFC95E', 22)
          c.fillStyle = '#FFC95E'
          c.beginPath()
          c.moveTo(0, -12)
          c.bezierCurveTo(7, -3, 6, 7, 0, 7)
          c.bezierCurveTo(-6, 7, -7, -3, 0, -12)
          c.fill()
          c.restore()
        }
      })
      break
    }
    case 'shield': {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0, -44)
      c.lineTo(36, -32)
      c.lineTo(36, -2)
      c.bezierCurveTo(36, 22, 18, 36, 0, 44)
      c.bezierCurveTo(-18, 36, -36, 22, -36, -2)
      c.lineTo(-36, -32)
      c.closePath()
      c.fill()
      c.strokeStyle = '#fff'
      c.lineWidth = 7
      c.lineCap = 'round'
      c.lineJoin = 'round'
      for (let i = 0; i < Math.min(4, n + 1); i++) {
        c.beginPath()
        c.moveTo(-18, 16 - i * 12)
        c.lineTo(0, 4 - i * 12)
        c.lineTo(18, 16 - i * 12)
        c.stroke()
      }
      break
    }
    case 'moon':
      glow('#C8D3EA', 60)
      c.fillStyle = '#DCE4F5'
      c.beginPath()
      c.arc(0, 0, 32, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#141B33'
      c.beginPath()
      c.arc(14, -10, 28, 0, Math.PI * 2)
      c.fill()
      break
    case 'sun':
      glow('#FFC95E', 64)
      c.fillStyle = '#FFC95E'
      c.beginPath()
      c.arc(0, 0, 24, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#FFC95E'
      c.lineWidth = 5
      c.lineCap = 'round'
      for (let i = 0; i < 10; i++) {
        const t = (i / 10) * Math.PI * 2
        c.beginPath()
        c.moveTo(Math.cos(t) * 33, Math.sin(t) * 33)
        c.lineTo(Math.cos(t) * 44, Math.sin(t) * 44)
        c.stroke()
      }
      break
    case 'cross':
      glow(color, 60)
      c.fillStyle = color
      c.fillRect(-6, -40, 12, 80)
      c.fillRect(-26, -20, 52, 12)
      break
    case 'star':
      glow('#FFD77A', 60)
      c.fillStyle = '#FFD77A'
      c.beginPath()
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 10 : 40
        const t = (i / 8) * Math.PI * 2 - Math.PI / 2
        c.lineTo(Math.cos(t) * r, Math.sin(t) * r)
      }
      c.closePath()
      c.fill()
      break
    case 'flame':
      glow(color, 56)
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0, -42)
      c.bezierCurveTo(30, -10, 28, 36, 0, 38)
      c.bezierCurveTo(-28, 36, -30, 0, -8, -16)
      c.bezierCurveTo(-6, -2, 4, 0, 0, -42)
      c.fill()
      c.fillStyle = '#FFE3A1'
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(14, 14, 12, 32, 0, 32)
      c.bezierCurveTo(-12, 32, -14, 14, 0, 0)
      c.fill()
      break
    case 'wheat':
      c.strokeStyle = '#C9A25A'
      c.lineWidth = 4
      c.beginPath()
      c.moveTo(0, 44)
      c.lineTo(0, -20)
      c.stroke()
      c.fillStyle = '#E3B05F'
      for (let i = 0; i < 5; i++) {
        ;[-1, 1].forEach((d) => {
          c.beginPath()
          c.ellipse(d * 7, -28 + i * 11, 5, 9, d * 0.45, 0, Math.PI * 2)
          c.fill()
        })
      }
      break
    case 'mountain':
      c.fillStyle = color + '88'
      c.beginPath()
      c.moveTo(-50, 36)
      c.lineTo(-10, -20)
      c.lineTo(10, 4)
      c.lineTo(24, -10)
      c.lineTo(50, 36)
      c.fill()
      c.fillStyle = color
      c.beginPath()
      c.moveTo(-36, 36)
      c.lineTo(4, -34)
      c.lineTo(42, 36)
      c.fill()
      c.fillStyle = '#fff'
      c.beginPath()
      c.moveTo(4, -34)
      c.lineTo(14, -16)
      c.lineTo(-6, -16)
      c.fill()
      break
    case 'heart':
      glow(color, 56)
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0, 30)
      c.bezierCurveTo(-46, 0, -28, -40, 0, -16)
      c.bezierCurveTo(28, -40, 46, 0, 0, 30)
      c.fill()
      break
    case 'battery':
      c.strokeStyle = TXT
      c.lineWidth = 5
      rr(c, -36, -18, 66, 36, 8)
      c.stroke()
      c.fillStyle = TXT
      c.fillRect(32, -8, 6, 16)
      c.fillStyle = color
      rr(c, -30, -12, Math.max(4, 54 * (n / 100)), 24, 4)
      c.fill()
      break
    case 'lumo': {
      // Wolle: Kreise im Ring
      c.fillStyle = '#F2F4F7'
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        c.beginPath()
        c.arc(Math.cos(a) * 30, Math.sin(a) * 30 - 2, 16, 0, Math.PI * 2)
        c.fill()
      }
      c.beginPath()
      c.arc(0, -2, 32, 0, Math.PI * 2)
      c.fill()
      // Gesicht
      c.fillStyle = '#3A3F4B'
      c.beginPath()
      c.ellipse(0, 6, 20, 23, 0, 0, Math.PI * 2)
      c.fill()
      // Stirnband
      c.fillStyle = color
      c.fillRect(-24, -14, 48, 8)
      // Augen
      c.fillStyle = '#fff'
      for (const x of [-8, 8]) {
        c.beginPath()
        c.arc(x, 2, 4.5, 0, Math.PI * 2)
        c.fill()
      }
      c.strokeStyle = '#fff'
      c.lineWidth = 2.5
      c.lineCap = 'round'
      c.beginPath()
      if (n >= 1) c.arc(0, 13, 7, 0.15 * Math.PI, 0.85 * Math.PI)
      else { c.moveTo(-5, 17); c.lineTo(5, 17) }
      c.stroke()
      break
    }
  }
  c.restore()
}

/* ------------------------------- Layout ------------------------------- */

/** Zeichenfläche passend zum echten Seitenverhältnis des Widgets (vom Startbildschirm gemeldet) */
export function dims(size: WSize, aspect?: number | null): [number, number] {
  const [w, h] = PX[size]
  if (!aspect || !Number.isFinite(aspect)) return [w, h]
  const base = w / h
  const a = Math.min(base * 1.6, Math.max(base / 1.6, aspect))
  return a >= base ? [Math.round(h * a), h] : [w, Math.round(w / a)]
}

/** Auflösungsfaktor: scharf auch auf hochauflösenden Displays */
const SCALE = 2

export function draw(canvas: HTMLCanvasElement, size: WSize, s: Spec, aspect?: number | null) {
  const [w, h] = dims(size, aspect)
  canvas.width = w * SCALE
  canvas.height = h * SCALE
  const c = canvas.getContext('2d')!
  c.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  c.imageSmoothingQuality = 'high'
  c.clearRect(0, 0, w, h)
  background(c, w, h, s)
  const P = size === 'small' ? 30 : 36
  // Kopfzeile
  c.fillStyle = s.accent
  c.font = `700 ${size === 'small' ? 22 : 24}px ${SANS}`
  c.textBaseline = 'top'
  c.fillText(s.label.toUpperCase(), P, P)
  let top = P + 40
  const bottom = h - P

  if (s.quote && !s.big && !s.rings) {
    // Vers-Layout
    const artW = s.art && size !== 'small' ? (size === 'large' ? 220 : 200) : 0
    if (s.art && size !== 'small') art(c, s.art, w - P - artW / 2, size === 'large' ? 170 : h / 2 + 10, artW * 0.9, s.accent, s.artN)
    if (s.art && size === 'small') art(c, s.art, w - 70, 70, 90, s.accent, s.artN)
    const qTop = size === 'large' && s.art ? 300 : top + (size === 'small' && s.art ? 50 : 0)
    const qW = w - P * 2 - (size === 'medium' ? artW : 0)
    const used = fitText(c, `„${s.quote.t}“`, P, qTop, qW, bottom - qTop - 40, (px) => `italic 500 ${px}px ${SERIF}`, size === 'small' ? 34 : 42, 18, TXT)
    c.fillStyle = LBL
    c.font = `500 ${size === 'small' ? 20 : 24}px ${SANS}`
    c.fillText(s.quote.ref + (s.sub ? ' · ' + s.sub : ''), P, Math.min(bottom - 26, qTop + used + 12))
    return
  }

  if (s.rings?.length) {
    const n = s.rings.length
    if (size === 'small' && n === 1) {
      ring(c, w / 2, h / 2 + 6, 104, 22, s.rings[0])
      if (s.sub) {
        c.fillStyle = LBL
        c.font = `500 22px ${SANS}`
        c.textAlign = 'center'
        c.fillText(s.sub, w / 2, h - P - 6)
        c.textAlign = 'left'
      }
      return
    }
    const areaH = size === 'large' ? 300 : h - top - P
    const r = Math.min((w - P * 2) / n / 2 - 14, areaH / 2 - 14)
    s.rings.forEach((g, i) => ring(c, P + ((w - P * 2) / n) * (i + 0.5), top + areaH / 2, r, size === 'small' ? 12 : 20, { ...g, label: g.label }))
    top += areaH + 20
    if (size !== 'large') return
  }

  // Wert-Layout
  const artS = size === 'small' ? 110 : size === 'medium' ? 200 : 240
  if (s.art) art(c, s.art, w - P - artS / 2, size === 'large' ? top + artS / 2 : size === 'small' ? P + 70 : h / 2 + 10, artS, s.accent, s.artN)
  const textW = w - P * 2 - (size === 'medium' && s.art ? artS : 0)
  if (s.big) {
    const bigPx = size === 'small' ? 92 : size === 'medium' ? 104 : 120
    c.font = `800 ${bigPx}px ${SANS}`
    let px = bigPx
    while (c.measureText(s.big).width > textW - 90 && px > 40) c.font = `800 ${(px -= 6)}px ${SANS}`
    const y = size === 'small' ? (s.art ? 150 : 110) : top + 4
    c.fillStyle = TXT
    c.fillText(s.big, P, y)
    const bw = c.measureText(s.big).width
    if (s.unit) {
      c.fillStyle = LBL
      c.font = `600 ${Math.round(px * 0.34)}px ${SANS}`
      c.fillText(s.unit, P + bw + 10, y + px * 0.52)
    }
    top = y + px + 8
  }
  if (s.sub) {
    c.fillStyle = TXT
    c.font = `600 ${size === 'small' ? 26 : 30}px ${SANS}`
    top += fitText(c, s.sub, P, top, textW, size === 'small' ? 70 : 80, (px) => `600 ${px}px ${SANS}`, size === 'small' ? 26 : 30, 18, TXT) + 4
  }
  if (s.sub2) {
    top += fitText(c, s.sub2, P, top, textW, 60, (px) => `500 ${px}px ${SANS}`, size === 'small' ? 22 : 26, 16, LBL) + 6
  }
  if (s.bar) {
    const by = size === 'small' ? Math.max(top + 6, bottom - 22) : top + 10
    bar(c, P, by, textW, 18, s.bar)
    top = by + 36
  }
  if (s.timeline) {
    const ty = size === 'small' ? bottom - 64 : Math.max(top + 10, size === 'medium' ? bottom - 76 : top + 10)
    timeline(c, P, ty, w - P * 2, size === 'small' ? 28 : 40, s.timeline)
    top = ty + 90
  }
  if (s.spark && size !== 'small') {
    const sh = size === 'large' ? 160 : Math.max(60, bottom - top - 10)
    const sy = size === 'large' ? top + 10 : bottom - sh
    spark(c, P, sy, size === 'medium' && s.art ? textW - 20 : w - P * 2, sh, s.spark)
    top = sy + sh + 24
  } else if (s.spark && size === 'small' && !s.bar && !s.timeline) {
    spark(c, P, bottom - 70, w - P * 2, 64, s.spark)
  }
  if (s.rows && size === 'large') {
    c.font = `500 28px ${SANS}`
    s.rows.slice(0, Math.floor((bottom - top) / 44)).forEach(([k, v], i) => {
      const y = top + i * 44
      c.fillStyle = LBL
      c.fillText(k, P, y)
      c.fillStyle = TXT
      c.textAlign = 'right'
      c.fillText(v, w - P, y)
      c.textAlign = 'left'
    })
    top += Math.min(s.rows.length, Math.floor((bottom - top) / 44)) * 44
  } else if (s.rows && size === 'medium' && !s.rings) {
    // Ziffernblatt mittel: Kacheln in zwei/drei Spalten
    const cols = w > 900 ? 4 : w > 600 ? 3 : 2
    const cw = (w - P * 2) / cols
    const rh = 74
    const n = Math.min(s.rows.length, cols * Math.max(1, Math.floor((bottom - top) / rh)))
    s.rows.slice(0, n).forEach(([k, v], i) => {
      const x = P + (i % cols) * cw
      const y = top + Math.floor(i / cols) * rh
      c.fillStyle = LBL
      c.font = `500 22px ${SANS}`
      c.fillText(k, x, y)
      c.fillStyle = TXT
      fitText(c, v, x, y + 26, cw - 12, 40, (px) => `700 ${px}px ${SANS}`, 32, 18, TXT)
    })
    top += Math.ceil(n / cols) * rh
  }
  if (s.quote && size === 'large' && bottom - top > 80) {
    const used = fitText(c, `„${s.quote.t}“`, P, top + 8, w - P * 2, bottom - top - 44, (px) => `italic 500 ${px}px ${SERIF}`, 30, 18, TXT)
    c.fillStyle = LBL
    c.font = `500 22px ${SANS}`
    c.fillText(s.quote.ref, P, top + 8 + used + 6)
  }
}

export function toPng(size: WSize, s: Spec, aspect?: number | null): string {
  const cv = document.createElement('canvas')
  draw(cv, size, s, aspect)
  return cv.toDataURL('image/png')
}
