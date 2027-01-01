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

export interface Stat {
  k: string
  v: string
  /** Farbpunkt / Fortschritt 0..1 */
  color?: string
  p?: number
}

export interface Spec {
  accent: string
  /** Hintergrundstimmung */
  bg?: 'plain' | 'night' | 'glow'
  label: string
  /** Uhrzeit der letzten Aktualisierung (oben rechts) */
  time?: string
  /** Hauptwert: Ring, Zahl oder Bild */
  ring?: Ring
  big?: string
  unit?: string
  art?: Art
  artN?: number
  /** farbige Statuspille unter dem Hauptwert */
  status?: { t: string; color: string }
  /** ein Satz mit Mehrwert: was heißt das, was tun? */
  insight?: string
  stats?: Stat[]
  chart?: { v: (number | null)[]; color: string; kind?: 'bars' | 'line'; labels?: string[]; /** hervorgehobene Säule (heute), sonst die letzte */ on?: number; colors?: (string | null)[]; fmt?: (n: number) => string }
  bar?: { p: number; color: string; marks?: number[]; left?: string; right?: string }
  /** Zeitleiste: Farben je Zelle, optional Markierung 0..1 */
  timeline?: { cells: string[]; mark?: number; ticks?: string[] }
}

const SANS = 'system-ui, -apple-system, Roboto, "Segoe UI", sans-serif'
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
  rr(c, 0, 0, w, h, 40)
  c.save()
  c.clip()
  const bg = s.bg ?? 'plain'
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, bg === 'night' ? '#1A2450' : '#18233F')
  g.addColorStop(1, bg === 'night' ? '#0D1330' : '#0E1529')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  const rg = c.createRadialGradient(w, 0, 0, w, 0, Math.max(w, h) * 0.9)
  rg.addColorStop(0, s.accent + (bg === 'glow' ? '40' : '2A'))
  rg.addColorStop(1, s.accent + '00')
  c.fillStyle = rg
  c.fillRect(0, 0, w, h)
  c.restore()
  rr(c, 1, 1, w - 2, h - 2, 39)
  c.strokeStyle = '#ffffff14'
  c.lineWidth = 2
  c.stroke()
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
      // Datenforscher: Gesicht, Haare, Brille (Rahmen in der Farbe des Zustands)
      const ink = '#1b1730'
      c.lineJoin = c.lineCap = 'round'
      c.strokeStyle = ink
      c.lineWidth = 3
      c.fillStyle = '#f8d8bf'
      for (const x of [-37, 37]) {
        c.beginPath()
        c.arc(x, 8, 6, 0, Math.PI * 2)
        c.fill()
        c.stroke()
      }
      rr(c, -36, -28, 72, 66, 30)
      c.fill()
      c.stroke()
      const hair = new Path2D('M-37 2C-42 -28 -20 -40 0 -38C24 -40 42 -24 37 2C33 -2 31 -8 30 -12C12 -10 -2 -13 -10 -20C-16 -11 -28 -11 -33 -11C-35 -7 -36 -3 -37 2z')
      c.fillStyle = '#2d3350'
      c.fill(hair)
      c.stroke(hair)
      for (const x of [-14.5, 14.5]) {
        c.fillStyle = ink
        c.beginPath()
        c.ellipse(x, 7, 5, 6.5, 0, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = '#fff'
        c.beginPath()
        c.arc(x + 2, 4.5, 2, 0, Math.PI * 2)
        c.fill()
        rr(c, x - 13, -4, 26, 22, 6)
        c.strokeStyle = ink
        c.lineWidth = 6
        c.stroke()
        c.strokeStyle = color
        c.lineWidth = 3.5
        c.stroke()
      }
      c.strokeStyle = ink
      c.lineWidth = 2.8
      c.beginPath()
      if (n >= 1) c.arc(0, 20, 8, 0.2 * Math.PI, 0.8 * Math.PI)
      else { c.moveTo(-5, 28); c.lineTo(5, 28) }
      c.stroke()
      break
    }
  }
  c.restore()
}

/* ------------------------------- Bausteine ------------------------------- */

const font = (wt: number, px: number) => `${wt} ${px}px ${SANS}`

/** eine Zeile einpassen (Schrift verkleinern, sonst kürzen) */
function line(c: CanvasRenderingContext2D, t: string, x: number, y: number, maxW: number, px: number, wt: number, color: string, align: CanvasTextAlign = 'left', min = 14) {
  let p = px
  c.font = font(wt, p)
  while (c.measureText(t).width > maxW && p > min) c.font = font(wt, (p -= 1))
  let s = t
  while (c.measureText(s).width > maxW && s.length > 2) s = s.slice(0, -2) + '…'
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'top'
  c.fillText(s, x, y)
  c.textAlign = 'left'
  return p
}

function pill(c: CanvasRenderingContext2D, t: string, color: string, x: number, y: number, maxW: number, h: number) {
  let px = Math.round(h * 0.52)
  c.font = font(700, px)
  while (c.measureText(t).width > maxW - h * 0.8 && px > 13) c.font = font(700, (px -= 1))
  const tw = Math.min(maxW, c.measureText(t).width + h * 0.8)
  rr(c, x, y, tw, h, h / 2)
  c.fillStyle = color + '33'
  c.fill()
  line(c, t, x + h * 0.4, y + (h - px) / 2 - 1, tw - h * 0.8, px, 700, color)
}

function bigValue(c: CanvasRenderingContext2D, s: Spec, x: number, y: number, w: number, h: number) {
  if (!s.big) return 0
  let px = Math.min(h, 120)
  c.font = font(800, px)
  const unitW = () => (s.unit ? (c.font = font(600, Math.round(px * 0.3)), c.measureText(s.unit).width + 8) : 0)
  for (;;) {
    c.font = font(800, px)
    const bw = c.measureText(s.big).width
    if (bw + unitW() <= w || px <= 30) break
    px -= 4
  }
  c.font = font(800, px)
  c.fillStyle = TXT
  c.textBaseline = 'top'
  c.fillText(s.big, x, y)
  const bw = c.measureText(s.big).width
  if (s.unit) line(c, s.unit, x + bw + 8, y + px * 0.6, Math.max(20, w - bw - 8), Math.round(px * 0.3), 600, LBL)
  return px
}

/** Hauptwert-Block: Ring, Bild oder große Zahl + Statuspille */
function hero(c: CanvasRenderingContext2D, s: Spec, x: number, y: number, w: number, h: number) {
  const pillH = s.status ? Math.max(30, Math.min(40, h * 0.16)) : 0
  const gap = s.status ? 12 : 0
  const ih = h - pillH - gap
  if (s.ring) {
    const r = Math.min(w, ih) / 2 - Math.max(8, ih * 0.06)
    const lw = Math.max(12, r * 0.2)
    ring(c, x + w / 2, y + ih / 2, r, lw, s.ring)
    if (s.status) {
      c.font = font(700, Math.round(pillH * 0.52))
      const tw = Math.min(w, c.measureText(s.status.t).width + pillH * 0.8)
      pill(c, s.status.t, s.status.color, x + (w - tw) / 2, y + ih + gap, w, pillH)
    }
    return
  }
  if (s.art && !s.big) {
    const a = Math.min(w, ih) * 0.9
    art(c, s.art, x + w / 2, y + ih / 2, a, s.accent, s.artN)
    if (s.status) pill(c, s.status.t, s.status.color, x, y + ih + gap, w, pillH)
    return
  }
  const px = bigValue(c, s, x, y + Math.max(0, (ih - Math.min(ih, 120)) / 2), w, Math.min(ih, 120))
  if (s.status) pill(c, s.status.t, s.status.color, x, Math.min(y + ih + gap, y + px + 18 + Math.max(0, (ih - Math.min(ih, 120)) / 2)), w, pillH)
}

function stats(c: CanvasRenderingContext2D, l: Stat[], x: number, y: number, w: number, h: number, cols: number) {
  const rows = Math.ceil(l.length / cols)
  const cw = w / cols
  const ch = Math.min(h / rows, 130)
  const lab = Math.round(Math.min(22, Math.max(15, ch * 0.24)))
  const val = Math.round(Math.min(38, Math.max(18, ch * 0.42)))
  l.forEach((st, i) => {
    const cx = x + (i % cols) * cw
    const cy = y + Math.floor(i / cols) * ch + Math.max(0, (ch - lab - val - 16) / 2)
    const iw = cw - 16
    let tx = cx
    if (st.color && st.p == null) {
      c.fillStyle = st.color
      c.beginPath()
      c.arc(cx + 6, cy + lab / 2 + 1, 6, 0, Math.PI * 2)
      c.fill()
      tx += 18
    }
    line(c, st.k, tx, cy, iw - (tx - cx), lab, 500, LBL)
    c.font = font(700, val)
    if (c.measureText(st.v).width > iw && c.measureText(st.v).width * 0.75 > iw && ch > lab + val * 1.6) fitText(c, st.v, cx, cy + lab + 6, iw, Math.min(ch - lab - 10, val * 2.2), (px) => font(700, px), Math.round(val * 0.8), 14, TXT, 1.1)
    else line(c, st.v, cx, cy + lab + 6, iw, val, 700, TXT)
    if (st.p != null) {
      const by = cy + lab + val + 12
      rr(c, cx, by, iw, 6, 3)
      c.fillStyle = '#ffffff1a'
      c.fill()
      rr(c, cx, by, Math.max(6, iw * Math.min(1, Math.max(0, st.p))), 6, 3)
      c.fillStyle = st.color ?? TXT
      c.fill()
    }
  })
}

function chart(c: CanvasRenderingContext2D, ch: NonNullable<Spec['chart']>, x: number, y: number, w: number, h: number) {
  const labH = ch.labels ? 26 : 0
  const ph = h - labH
  const v = ch.v.filter((n): n is number => n != null)
  if (!v.length || ph < 20) return
  const n = ch.v.length
  const fmt = ch.fmt ?? ((k: number) => String(Math.round(k)))
  if ((ch.kind ?? 'bars') === 'bars') {
    const hi = Math.max(...v) || 1
    const gap = Math.max(6, (w / n) * 0.28)
    const bw = (w - gap * (n - 1)) / n
    const on = ch.on ?? n - 1
    ch.v.forEach((val, i) => {
      const bx = x + i * (bw + gap)
      const bh = val == null ? 4 : Math.max(6, (val / hi) * (ph - 26))
      const col = ch.colors?.[i] ?? ch.color
      rr(c, bx, y + ph - bh, bw, bh, Math.min(8, bw / 3))
      c.fillStyle = val == null ? '#ffffff22' : i === on ? col : col + 'AA'
      c.fill()
      if (i === on && val != null && bw > 18) line(c, fmt(val), bx + bw / 2, y + ph - bh - 24, bw + gap * 2, 19, 700, TXT, 'center')
      if (ch.labels) line(c, ch.labels[i] ?? '', bx + bw / 2, y + ph + 6, bw + gap, 18, i === on ? 700 : 500, i === on ? TXT : LBL, 'center')
    })
    return
  }
  // Linie mit Hoch/Tief rechts
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const lw = 56
  const cw = w - lw
  const pts = ch.v.map((k, i) => (k == null ? null : ([x + (i / Math.max(1, n - 1)) * cw, y + 10 + (ph - 20) - ((k - lo) / (hi - lo || 1)) * (ph - 20)] as const))).filter((p): p is readonly [number, number] => p != null)
  if (pts.length < 2) return
  const g = c.createLinearGradient(0, y, 0, y + ph)
  g.addColorStop(0, ch.color + '55')
  g.addColorStop(1, ch.color + '00')
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.lineTo(pts.at(-1)![0], y + ph)
  c.lineTo(pts[0][0], y + ph)
  c.closePath()
  c.fillStyle = g
  c.fill()
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.strokeStyle = ch.color
  c.lineWidth = 4
  c.lineJoin = 'round'
  c.stroke()
  const [lx, ly] = pts.at(-1)!
  c.fillStyle = ch.color
  c.beginPath()
  c.arc(lx, ly, 7, 0, Math.PI * 2)
  c.fill()
  line(c, fmt(hi), x + w, y, lw - 6, 18, 600, LBL, 'right')
  line(c, fmt(lo), x + w, y + ph - 20, lw - 6, 18, 600, LBL, 'right')
  if (ch.labels) {
    line(c, ch.labels[0] ?? '', x, y + ph + 6, cw / 2, 18, 500, LBL)
    line(c, ch.labels.at(-1) ?? '', x + cw, y + ph + 6, cw / 2, 18, 700, TXT, 'right')
  }
}

function gauge(c: CanvasRenderingContext2D, b: NonNullable<Spec['bar']>, x: number, y: number, w: number, h: number) {
  const bh = Math.min(16, h * 0.4)
  rr(c, x, y, w, bh, bh / 2)
  c.fillStyle = '#ffffff1a'
  c.fill()
  rr(c, x, y, Math.max(bh, w * Math.min(1, b.p)), bh, bh / 2)
  c.fillStyle = b.color
  c.fill()
  for (const m of b.marks ?? []) {
    c.fillStyle = '#ffffff88'
    c.fillRect(x + w * m - 1.5, y - 4, 3, bh + 8)
  }
  if (b.left || b.right) {
    if (b.left) line(c, b.left, x, y + bh + 8, w / 2, 18, 500, LBL)
    if (b.right) line(c, b.right, x + w, y + bh + 8, w / 2, 18, 500, LBL, 'right')
  }
}

/** Zusatzbereich: Diagramm, Fortschritt oder Zeitleiste */
function extra(c: CanvasRenderingContext2D, s: Spec, x: number, y: number, w: number, h: number) {
  if (s.chart) chart(c, s.chart, x, y, w, h)
  else if (s.timeline) timeline(c, x, y + Math.max(0, h - 74) / 2, w, Math.min(36, h * 0.4), s.timeline)
  else if (s.bar) gauge(c, s.bar, x, y + Math.max(0, h - 44) / 2, w, 44)
}
const hasExtra = (s: Spec) => !!(s.chart || s.timeline || s.bar)
const hasHero = (s: Spec) => !!(s.ring || s.big || s.art)

/* ------------------------------- Layout ------------------------------- */

/** Zeichenfläche passend zum echten Seitenverhältnis des Widgets (vom Startbildschirm gemeldet) */
export function dims(size: WSize, aspect?: number | null): [number, number] {
  const [w, h] = PX[size]
  if (!aspect || !Number.isFinite(aspect)) return [w, h]
  const base = w / h
  const a = Math.min(base * 2, Math.max(base / 2, aspect))
  return a >= base ? [Math.round(h * a), h] : [w, Math.round(w / a)]
}

/** Auflösungsfaktor: scharf auch auf hochauflösenden Displays. Android lehnt Widget-Bilder über dem 1,5-Fachen der Bildschirmfläche ab, daher Abstand halten */
export const scaleFor = (w: number, h: number, screenPx: number) => Math.min(2, Math.sqrt((1.3 * screenPx) / (w * h)))
const screenPx = () => (typeof screen === 'undefined' || !screen.width ? Infinity : screen.width * screen.height * (window.devicePixelRatio || 1) ** 2)

export function draw(canvas: HTMLCanvasElement, size: WSize, s: Spec, aspect?: number | null) {
  const [w, h] = dims(size, aspect)
  const k = scaleFor(w, h, screenPx())
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const c = canvas.getContext('2d')!
  c.setTransform(k, 0, 0, k, 0, 0)
  c.imageSmoothingQuality = 'high'
  c.clearRect(0, 0, w, h)
  background(c, w, h, s)
  const P = Math.round(Math.min(w, h) * 0.075) + 4
  // Kopf: Punkt + Titel links, Uhrzeit rechts
  const headPx = Math.round(Math.min(24, Math.max(18, Math.min(w, h) * 0.055)))
  c.fillStyle = s.accent
  c.beginPath()
  c.arc(P + 6, P + headPx / 2 + 1, 6, 0, Math.PI * 2)
  c.fill()
  c.font = font(500, headPx - 4)
  const tW = s.time ? c.measureText(s.time).width + 10 : 0
  if (s.time) line(c, s.time, w - P, P + 3, tW, headPx - 4, 500, LBL, 'right')
  line(c, s.label.toUpperCase(), P + 20, P, w - P * 2 - 20 - tW, headPx, 700, TXT)
  c.save()
  rr(c, 0, 0, w, h, 40)
  c.clip()
  const x0 = P
  const y0 = P + headPx + 18
  const W = w - P * 2
  const H = h - P - y0
  const wide = w / h >= 1.4
  const tall = h / w >= 1.4

  const insightBox = (x: number, y: number, ww: number, hh: number, max = 26) => (s.insight ? fitText(c, s.insight, x, y, ww, hh, (px) => font(500, px), max, 15, '#DCE3F0', 1.25) : 0)

  if (!wide && !(size === 'large' && !tall)) {
    // klein / hoch: Hauptwert oben, darunter Text oder Zusatz
    if (!hasHero(s) && s.stats) {
      const ih = s.insight ? Math.min(H * 0.3, 70) : 0
      stats(c, s.stats.slice(0, tall ? 8 : 4), x0, y0, W, H - ih - (ih ? 10 : 0), 2)
      if (ih) insightBox(x0, y0 + H - ih, W, ih, 22)
    } else {
      const heroH = hasExtra(s) || s.insight || s.stats ? H * (tall ? 0.42 : 0.6) : H
      hero(c, s, x0, y0, W, heroH)
      let y = y0 + heroH + 14
      const rest = y0 + H - y
      if (tall && s.stats) {
        const sh = Math.min(rest * 0.45, Math.ceil(s.stats.length / 2) * 80)
        stats(c, s.stats.slice(0, 6), x0, y, W, sh, 2)
        y += sh + 10
      }
      const rem = y0 + H - y
      if (hasExtra(s) && (!s.insight || tall)) {
        const eh = s.insight ? rem * 0.55 : rem
        extra(c, s, x0, y, W, eh)
        if (s.insight) insightBox(x0, y + eh + 8, W, rem - eh - 8, 22)
      } else if (s.insight) insightBox(x0, y, W, rem, 22)
      else if (s.stats && !tall) stats(c, s.stats.slice(0, 2), x0, y, W, rem, 2)
    }
    c.restore()
    return
  }

  if (wide) {
    // mittel / breit: links Hauptwert, rechts Text + Werte/Diagramm
    if (!hasHero(s)) {
      const ih = s.insight ? Math.min(H * 0.28, 64) : 0
      if (s.stats) stats(c, s.stats.slice(0, W > 900 ? 8 : 6), x0, y0, W, H - ih - (ih ? 8 : 0), W > 900 ? 4 : 3)
      else if (hasExtra(s)) extra(c, s, x0, y0, W, H - ih - (ih ? 8 : 0))
      if (ih) insightBox(x0, y0 + H - ih, W, ih, 24)
      c.restore()
      return
    }
    const lw = s.ring ? Math.min(H, W * 0.38) : Math.min(W * 0.42, 340)
    hero(c, s, x0, y0, lw, H)
    const rx = x0 + lw + 30
    const rw = W - lw - 30
    let y = y0
    if (s.insight) {
      const ih = hasExtra(s) || s.stats ? Math.min(H * 0.4, 84) : H
      insightBox(rx, y, rw, ih, 26)
      y += ih + 10
    }
    const rem = y0 + H - y
    if (s.stats && (!hasExtra(s) || rem > 220)) {
      const sh = hasExtra(s) ? rem * 0.45 : rem
      stats(c, s.stats.slice(0, 4), rx, y, rw, sh, 2)
      y += sh + 10
    }
    if (hasExtra(s)) extra(c, s, rx, y, rw, y0 + H - y)
    c.restore()
    return
  }

  // groß (quadratisch): oben Hauptwert + Text, Mitte Werte, unten Diagramm
  const topH = hasHero(s) ? H * 0.38 : 0
  if (topH) {
    const lw = s.ring ? topH : W * 0.48
    hero(c, s, x0, y0, lw, topH)
    insightBox(x0 + lw + 28, y0 + 6, W - lw - 28, topH - 6, 26)
  }
  let y = y0 + topH + (topH ? 22 : 0)
  if (!topH && s.insight) {
    const ih = Math.min(80, (y0 + H - y) * 0.2)
    insightBox(x0, y, W, ih, 26)
    y += ih + 12
  }
  const rem2 = y0 + H - y
  if (s.stats) {
    const sh = hasExtra(s) ? Math.min(rem2 * 0.5, (s.stats.length === 4 ? 1 : Math.ceil(Math.min(6, s.stats.length) / 3)) * 100) : rem2
    const sl = s.stats.slice(0, hasExtra(s) ? 6 : 9)
    stats(c, sl, x0, y, W, sh, sl.length === 4 ? 4 : 3)
    y += sh + 16
  }
  if (hasExtra(s)) extra(c, s, x0, y, W, y0 + H - y)
  c.restore()
}

export function toPng(size: WSize, s: Spec, aspect?: number | null): string {
  const cv = document.createElement('canvas')
  draw(cv, size, s, aspect)
  return cv.toDataURL('image/png')
}
