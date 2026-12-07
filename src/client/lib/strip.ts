import type { Booth, FilterId, FrameId, Track } from '../../shared/types'
import { CSS_FILTERS as ENGINE_CSS_FILTERS, FILTERS, FILTER_OPTIONS, GRAIN_FILTERS } from '../../shared/filters'


export type StripInput = {
  mode: Booth['mode']
  layout: Booth['layout']
  theme: Booth['theme']
  filter: FilterId
  frame: FrameId
  cityA: string
  cityB: string
  nameA: string
  nameB: string
  showDate: boolean
  showCities: boolean
  showGrain: boolean
  track: Track | null
  lyric: string
  poses: string[]
  date?: Date
}

type FrameStyle = {
  bg: string
  ink: string
  sub: string
  accent: string
  line: string
}

const FRAME_STYLES: Record<FrameId, FrameStyle> = {
  black: {
    bg: '#101010',
    ink: '#f7f1e6',
    sub: '#9b958b',
    accent: '#f2c14e',
    line: 'rgba(247,241,230,0.16)',
  },
  white: {
    bg: '#fdfcf8',
    ink: '#141414',
    sub: '#8a867d',
    accent: '#bd6440',
    line: 'rgba(20,20,20,0.14)',
  },
  lace: {
    bg: '#f4ecdc',
    ink: '#493e2f',
    sub: '#8b7b63',
    accent: '#a7614a',
    line: 'rgba(73,62,47,0.25)',
  },
  checker: {
    bg: '#fdf2fb',
    ink: '#511c56',
    sub: '#9a5aa0',
    accent: '#e2609f',
    line: 'rgba(81,28,86,0.28)',
  },
  anime: {
    bg: '#ffe7f1',
    ink: '#221d43',
    sub: '#6d5b8e',
    accent: '#ff5d8f',
    line: 'rgba(34,29,67,0.22)',
  },
  manga: {
    bg: '#fbfaf7',
    ink: '#111111',
    sub: '#6a6a6a',
    accent: '#111111',
    line: 'rgba(17,17,17,0.24)',
  },
  sakura: {
    bg: '#fff6f4',
    ink: '#57283a',
    sub: '#a4758a',
    accent: '#e2658f',
    line: 'rgba(87,40,58,0.22)',
  },
  neon: {
    bg: '#0b0b16',
    ink: '#f4f2ff',
    sub: '#9a8fd0',
    accent: '#3ef0ff',
    line: 'rgba(244,242,255,0.22)',
  },
}

type Metrics = {
  cols: number
  rows: number
  cellW: number
  cellH: number
  gap: number
  pad: number
  header: number
  footer: number
}

function metrics(o: StripInput): Metrics {
  if (o.mode === 'coop')
    return {
      cols: 2,
      rows: 4,
      cellW: 400,
      cellH: 533,
      gap: 12,
      pad: 30,
      header: 88,
      footer: 186,
    }
  if (o.layout === 'album')
    return {
      cols: 1,
      rows: 4,
      cellW: 444,
      cellH: 552,
      gap: 10,
      pad: 30,
      header: 92,
      footer: 300,
    }
  if (o.layout === 'grid')
    return {
      cols: 2,
      rows: 2,
      cellW: 430,
      cellH: 573,
      gap: 12,
      pad: 30,
      header: 88,
      footer: 164,
    }
  return {
    cols: 1,
    rows: 4,
    cellW: 444,
    cellH: 592,
    gap: 12,
    pad: 30,
    header: 88,
    footer: 164,
  }
}

export const CSS_FILTERS = ENGINE_CSS_FILTERS

function loadImage(
  src: string,
  anonymous = false,
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null)
    const img = new Image()
    if (anonymous) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function drawCover(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.width, h / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function applyFilter(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  filter: FilterId,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  g.filter = CSS_FILTERS[filter]
  drawCover(g, img, x, y, w, h)
  g.filter = 'none'
  if (filter === 'glow') {
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.3
    g.filter = 'blur(14px) brightness(1.3) saturate(1.15)'
    drawCover(g, img, x, y, w, h)
    g.restore()
    g.filter = 'none'
  }
  if (filter === 'vintage') {
    g.fillStyle = 'rgba(255,164,88,0.11)'
    g.fillRect(x, y, w, h)
    g.fillStyle = 'rgba(255,214,150,0.06)'
    g.fillRect(x, y, w, h * 0.4)
  }
  if (filter === 'bw') {
    g.fillStyle = 'rgba(255,255,255,0.02)'
    g.fillRect(x, y, w, h)
  }
}

function drawChecker(g: CanvasRenderingContext2D, w: number, h: number) {
  const size = 26
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      const odd = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0
      g.fillStyle = odd ? '#ffd1ec' : '#f7e8ff'
      g.fillRect(x, y, size, size)
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.5)'
  for (let y = 0; y < h; y += size * 2) g.fillRect(0, y, w, 3)
}

function drawLace(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: FrameStyle,
) {
  g.fillStyle = style.bg
  g.fillRect(0, 0, w, h)
  g.strokeStyle = 'rgba(167,97,74,0.35)'
  g.lineWidth = 1.5
  const r = 13
  for (let x = r; x < w; x += r * 2) {
    g.beginPath()
    g.arc(x, 12, r, 0, Math.PI)
    g.stroke()
    g.beginPath()
    g.arc(x, h - 12, r, Math.PI, Math.PI * 2)
    g.stroke()
  }
  for (let y = r; y < h; y += r * 2) {
    g.beginPath()
    g.arc(12, y, r, Math.PI * 0.5, Math.PI * 1.5)
    g.stroke()
    g.beginPath()
    g.arc(w - 12, y, r, Math.PI * 1.5, Math.PI * 0.5)
    g.stroke()
  }
  g.strokeStyle = 'rgba(73,62,47,0.28)'
  g.lineWidth = 1
  g.strokeRect(24.5, 24.5, w - 49, h - 49)
}

/** Anime dawn: pastel sky wash, low sun bloom, manga rays and sparkles. */
function drawAnime(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#ffe9f3')
  sky.addColorStop(0.45, '#ffe3c4')
  sky.addColorStop(1, '#cfc0ff')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)

  const cx = w * 0.78
  const cy = h * 0.16
  for (let r = 150; r > 0; r -= 12) {
    g.fillStyle =
      r % 24 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,186,214,0.14)'
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
  }

  g.strokeStyle = 'rgba(255,255,255,0.45)'
  g.lineWidth = 2
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    g.beginPath()
    g.moveTo(cx + Math.cos(a) * 158, cy + Math.sin(a) * 158)
    g.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * w)
    g.stroke()
  }

  for (let i = 0; i < 30; i++) {
    const x = ((i * 97) % w) + 14
    const y = ((i * 211) % h) + 20
    const s = 4 + (i % 4) * 2
    g.fillStyle = i % 3 === 0 ? 'rgba(255,93,143,0.65)' : 'rgba(255,255,255,0.85)'
    g.beginPath()
    g.moveTo(x, y - s)
    g.lineTo(x + s * 0.35, y)
    g.lineTo(x, y + s)
    g.lineTo(x - s * 0.35, y)
    g.closePath()
    g.fill()
  }

  g.strokeStyle = 'rgba(34,29,67,0.65)'
  g.lineWidth = 3
  g.strokeRect(16.5, 16.5, w - 33, h - 33)
  g.strokeStyle = 'rgba(255,255,255,0.6)'
  g.lineWidth = 1.4
  g.strokeRect(23.5, 23.5, w - 47, h - 47)
}

/** Manga page: paper white, ink wedges, screentone dots and a bold rule. */
function drawManga(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  g.fillStyle = '#fbfaf7'
  g.fillRect(0, 0, w, h)

  g.fillStyle = 'rgba(17,17,17,0.88)'
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(w * 0.36, 0)
  g.lineTo(0, h * 0.14)
  g.closePath()
  g.fill()
  g.beginPath()
  g.moveTo(w, h)
  g.lineTo(w * 0.64, h)
  g.lineTo(w, h * 0.86)
  g.closePath()
  g.fill()

  const step = 14
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const t = (x + y) / (w + h)
      if (t < 0.42) continue
      const r = 0.7 + t * 1.9
      g.fillStyle = `rgba(17,17,17,${((t - 0.42) * 0.45).toFixed(3)})`
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  }

  g.strokeStyle = 'rgba(17,17,17,0.5)'
  g.lineWidth = 1.2
  for (let i = 0; i < 22; i++) {
    const y = h * 0.08 + i * (h * 0.018)
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(w * (0.12 + (i % 5) * 0.05), y - 26)
    g.stroke()
  }

  g.strokeStyle = '#111111'
  g.lineWidth = 8
  g.strokeRect(10, 10, w - 20, h - 20)
  g.lineWidth = 1.5
  g.strokeRect(26.5, 26.5, w - 53, h - 53)
}

/** Sakura: washi paper fibres with blossoms pinned along every edge. */
function drawSakura(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  g.fillStyle = '#fff6f4'
  g.fillRect(0, 0, w, h)

  for (let i = 0; i < 1200; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,197,214,0.17)' : 'rgba(210,170,180,0.09)'
    g.fillRect(
      Math.random() * w,
      Math.random() * h,
      8 + Math.random() * 14,
      1,
    )
  }

  const petal = (x: number, y: number, r: number, rot: number, alpha: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(rot)
    g.globalAlpha = alpha
    g.fillStyle = '#ffc3d6'
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(r * 0.9, -r * 0.7, r * 1.5, r * 0.2, 0, r)
    g.bezierCurveTo(-r * 1.5, r * 0.2, -r * 0.9, -r * 0.7, 0, 0)
    g.fill()
    g.strokeStyle = 'rgba(190,120,140,0.45)'
    g.lineWidth = 1
    g.stroke()
    g.restore()
  }

  for (let i = 0; i < 36; i++) {
    let x = 0
    let y = 0
    const edge = i % 4
    if (edge === 0) {
      x = (i * 137) % w
      y = 30 + (i % 3) * 18
    } else if (edge === 1) {
      x = (i * 211) % w
      y = h - 32 - (i % 3) * 18
    } else if (edge === 2) {
      x = 30 + (i % 3) * 18
      y = (i * 173) % h
    } else {
      x = w - 32 - (i % 3) * 18
      y = (i * 191) % h
    }
    petal(x, y, 9 + (i % 4) * 4, i * 0.7, 0.55 + (i % 3) * 0.13)
  }

  g.strokeStyle = 'rgba(87,40,58,0.38)'
  g.lineWidth = 2
  g.strokeRect(20.5, 20.5, w - 41, h - 41)
  g.strokeStyle = 'rgba(190,120,140,0.32)'
  g.lineWidth = 1
  g.strokeRect(30.5, 30.5, w - 61, h - 61)
}

/** Neon Tokyo: midnight gradient, magenta grid, cyan scanlines. */
function drawNeon(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#12102a')
  bg.addColorStop(0.55, '#0b0b16')
  bg.addColorStop(1, '#1b0a24')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)

  const horizon = h * 0.28
  g.strokeStyle = 'rgba(255,62,165,0.26)'
  g.lineWidth = 1.2
  for (let i = 1; i <= 12; i++) {
    const y = horizon + Math.pow(i / 12, 1.7) * (h - horizon)
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(w, y)
    g.stroke()
  }
  g.strokeStyle = 'rgba(62,240,255,0.2)'
  for (let i = -12; i <= 12; i++) {
    g.beginPath()
    g.moveTo(w / 2 + i * 18, horizon)
    g.lineTo(w / 2 + i * 260, h)
    g.stroke()
  }
  g.fillStyle = 'rgba(62,240,255,0.4)'
  g.fillRect(0, horizon - 1.5, w, 3)

  g.fillStyle = 'rgba(255,255,255,0.045)'
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.2)

  g.strokeStyle = 'rgba(255,62,165,0.85)'
  g.lineWidth = 2.5
  g.strokeRect(14.5, 14.5, w - 29, h - 29)
  g.strokeStyle = 'rgba(62,240,255,0.5)'
  g.lineWidth = 1.2
  g.strokeRect(22.5, 22.5, w - 45, h - 45)
}

function drawGrain(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  dark: boolean,
) {
  g.globalAlpha = dark ? 0.05 : 0.035
  for (let i = 0; i < Math.min(4200, w * h * 0.004); i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#000000'
    g.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4)
  }
  g.globalAlpha = 1
}

function dateStamp(date: Date) {
  const yy = String(date.getFullYear()).slice(2)
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yy} ${mm} ${dd}`
}

function readableDate(date: Date) {
  return date
    .toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })
    .toUpperCase()
}

function drawBarcode(g: CanvasRenderingContext2D, cx: number, y: number) {
  g.fillStyle = 'rgba(120,115,105,0.55)'
  let x = cx - 62
  for (let i = 0; i < 30; i++) {
    const width = i % 4 === 0 ? 3 : i % 3 === 0 ? 2 : 1
    const height = 10 + ((i * 7) % 9)
    g.fillRect(x, y, width, height)
    x += width + 2
  }
}

function fitText(g: CanvasRenderingContext2D, value: string, max: number) {
  if (g.measureText(value).width <= max) return value
  let text = value
  while (text.length > 1 && g.measureText(`${text}…`).width > max)
    text = text.slice(0, -1)
  return `${text}…`
}

function drawAlbumFooter(
  g: CanvasRenderingContext2D,
  o: StripInput,
  style: FrameStyle,
  width: number,
  top: number,
  art: HTMLImageElement | null,
  pad: number,
) {
  g.strokeStyle = style.line
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(pad, top + 20)
  g.lineTo(width - pad, top + 20)
  g.stroke()

  const size = 136
  const x = pad + 2
  const y = top + 42
  g.save()
  g.beginPath()
  g.roundRect(x, y, size, size, 8)
  g.clip()
  if (art) drawCover(g, art, x, y, size, size)
  else {
    g.fillStyle =
      o.frame === 'black' || o.frame === 'neon' ? '#262626' : '#e2dacb'
    g.fillRect(x, y, size, size)
    g.strokeStyle = style.line
    g.lineWidth = 1
    for (let r = 18; r < size; r += 9) {
      g.beginPath()
      g.arc(x + size / 2, y + size / 2, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.fillStyle = style.sub
    g.font = "500 7px 'DM Mono', monospace"
    g.textAlign = 'center'
    g.fillText('NO ART', x + size / 2, y + size / 2 + 3)
    g.textAlign = 'left'
  }
  g.restore()
  g.strokeStyle = style.line
  g.lineWidth = 1
  g.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1)

  const tx = x + size + 20
  const tw = width - tx - pad
  const title = o.track?.title || 'No track selected'
  const artist = o.track?.artist || 'SIDEB STUDIO'
  const album = o.track?.album || ''

  g.textAlign = 'left'
  g.fillStyle = style.ink
  g.font = "500 26px 'Instrument Serif', Georgia, serif"
  g.fillText(fitText(g, title, tw), tx, y + 28)
  g.fillStyle = style.accent
  g.font = "500 10px 'DM Mono', monospace"
  g.fillText(fitText(g, artist.toUpperCase(), tw), tx, y + 48)
  if (album) {
    g.fillStyle = style.sub
    g.font = "500 8px 'DM Mono', monospace"
    g.fillText(fitText(g, album.toUpperCase(), tw), tx, y + 64)
  }
  if (o.lyric) {
    g.fillStyle = style.ink
    g.font = "italic 400 18px 'Instrument Serif', Georgia, serif"
    g.fillText(fitText(g, `“${o.lyric}”`, tw), tx, y + 94)
  }
  g.fillStyle = style.sub
  g.font = "500 8px 'DM Mono', monospace"
  g.fillText('4 POSES · 1 SONG · 1 ALBUM', tx, y + 120)

  g.strokeStyle = style.line
  g.beginPath()
  g.moveTo(pad, y + size + 22)
  g.lineTo(width - pad, y + size + 22)
  g.stroke()

  g.textAlign = 'center'
  g.fillStyle = style.ink
  g.font = "italic 400 24px 'Instrument Serif', Georgia, serif"
  const place = o.showCities ? o.cityA || 'Somewhere' : 'SIDEB'
  g.fillText(place, width / 2, y + size + 56)
  if (o.nameA) {
    g.fillStyle = style.sub
    g.font = "500 9px 'DM Mono', monospace"
    g.fillText(o.nameA.toUpperCase(), width / 2, y + size + 74)
  }
  g.fillStyle = style.sub
  g.font = "500 9px 'DM Mono', monospace"
  g.fillText(
    o.showDate ? readableDate(o.date ?? new Date()) : 'SIDEB STUDIO',
    width / 2,
    y + size + 94,
  )
  g.fillText('SIDEB STUDIO · EST. 2026', width / 2, y + size + 112)
  drawBarcode(g, width / 2, y + size + 124)
}

export async function createStripCanvas(
  o: StripInput,
  scale = 1,
): Promise<HTMLCanvasElement> {
  try {
    await document.fonts.ready
  } catch {
    /* fonts are optional */
  }
  const m = metrics(o)
  const style = FRAME_STYLES[o.frame]
  const W = m.cols * m.cellW + (m.cols - 1) * m.gap + m.pad * 2
  const H =
    m.header +
    m.pad +
    m.rows * m.cellH +
    (m.rows - 1) * m.gap +
    m.footer +
    m.pad
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  const g = canvas.getContext('2d')!
  g.scale(scale, scale)
  const date = o.date ?? new Date()
  const albumEdition = o.mode === 'solo' && o.layout === 'album'
  const art = albumEdition && o.track?.artworkUrl
    ? await loadImage(o.track.artworkUrl, true)
    : null

  g.fillStyle = style.bg
  g.fillRect(0, 0, W, H)
  if (o.frame === 'checker') drawChecker(g, W, H)
  if (o.frame === 'lace') drawLace(g, W, H, style)
  if (o.frame === 'anime') drawAnime(g, W, H)
  if (o.frame === 'manga') drawManga(g, W, H)
  if (o.frame === 'sakura') drawSakura(g, W, H)
  if (o.frame === 'neon') drawNeon(g, W, H)
  if (o.frame === 'black' || o.frame === 'white')
    drawGrain(g, W, H, o.frame === 'black')
  if (o.showGrain && GRAIN_FILTERS.has(o.filter))
    drawGrain(g, W, H, o.filter === 'bw')

  // Header
  g.fillStyle = style.ink
  g.font = "500 23px 'Instrument Serif', Georgia, serif"
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillText('S I D E B', m.pad, 44)
  g.textAlign = 'right'
  g.font = "500 9px 'DM Mono', monospace"
  g.fillStyle = style.sub
  g.fillText(
    albumEdition
      ? 'ALBUM EDITION · 1 SONG'
      : o.mode === 'coop'
        ? '2 CITIES · 1 SONG'
        : '4 POSES · 1 SONG',
    W - m.pad,
    42,
  )
  g.textAlign = 'left'
  g.strokeStyle = style.line
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(m.pad, m.header - 16)
  g.lineTo(W - m.pad, m.header - 16)
  g.stroke()

  const images = await Promise.all(o.poses.map((pose) => loadImage(pose)))
  const startX = m.pad
  const startY = m.header + m.pad * 0.55

  for (let i = 0; i < m.cols * m.rows; i++) {
    const col = i % m.cols
    const row = Math.floor(i / m.cols)
    const poseIndex =
      o.mode === 'coop' ? col * 4 + row : row * m.cols + col
    const x = startX + col * (m.cellW + m.gap)
    const y = startY + row * (m.cellH + m.gap)
    const img = images[poseIndex] ?? null

    g.save()
    g.beginPath()
    g.rect(x, y, m.cellW, m.cellH)
    g.clip()
    if (img) {
      applyFilter(g, img, o.filter, x, y, m.cellW, m.cellH)
    } else {
      g.fillStyle =
        o.frame === 'black' || o.frame === 'neon' ? '#1d1d1d' : '#e7e1d4'
      g.fillRect(x, y, m.cellW, m.cellH)
      g.strokeStyle = style.line
      g.lineWidth = 1
      g.setLineDash([6, 6])
      g.strokeRect(x + 14, y + 14, m.cellW - 28, m.cellH - 28)
      g.setLineDash([])
      g.fillStyle = style.sub
      g.font = "500 10px 'DM Mono', monospace"
      g.textAlign = 'center'
      g.fillText('WAITING FOR LIGHT', x + m.cellW / 2, y + m.cellH / 2)
      g.textAlign = 'left'
    }
    if (o.showDate && img) {
      g.font = `500 ${Math.round(m.cellW * 0.042)}px 'DM Mono', monospace`
      g.fillStyle = 'rgba(10,8,6,0.35)'
      g.fillText(
        dateStamp(date),
        x + m.cellW - 13 + 1,
        y + m.cellH - 15 + 1,
      )
      g.fillStyle = '#ff9d42'
      g.textAlign = 'right'
      g.fillText(dateStamp(date), x + m.cellW - 13, y + m.cellH - 15)
      g.textAlign = 'left'
    }
    g.restore()
    g.strokeStyle = style.line
    g.lineWidth = 1
    g.strokeRect(x + 0.5, y + 0.5, m.cellW - 1, m.cellH - 1)
  }

  // Footer
  const fy = startY + m.rows * m.cellH + (m.rows - 1) * m.gap
  g.strokeStyle = style.line
  g.beginPath()
  g.moveTo(m.pad, fy + m.footer * 0.18)
  g.lineTo(W - m.pad, fy + m.footer * 0.18)
  g.stroke()

  if (albumEdition) {
    drawAlbumFooter(g, o, style, W, fy, art, m.pad)
    return canvas
  }

  g.textAlign = 'center'
  g.fillStyle = style.ink
  if (o.mode === 'coop' && o.showCities) {
    const columns = [0, 1]
    for (const col of columns) {
      const city = col === 0 ? o.cityA : o.cityB
      const name = col === 0 ? o.nameA : o.nameB
      const cx = startX + col * (m.cellW + m.gap) + m.cellW / 2
      g.font = "italic 400 25px 'Instrument Serif', Georgia, serif"
      g.fillStyle = style.ink
      g.fillText(city || (col === 0 ? 'City A' : 'City B'), cx, fy + 62)
      if (name) {
        g.font = "500 9px 'DM Mono', monospace"
        g.fillStyle = style.sub
        g.fillText(name.toUpperCase(), cx, fy + 80)
      }
    }
  } else if (o.showCities) {
    g.font = "italic 400 26px 'Instrument Serif', Georgia, serif"
    g.fillStyle = style.ink
    g.fillText(o.cityA || 'Somewhere', W / 2, fy + 64)
    if (o.nameA) {
      g.font = "500 9px 'DM Mono', monospace"
      g.fillStyle = style.sub
      g.fillText(o.nameA.toUpperCase(), W / 2, fy + 82)
    }
  }

  g.font = "500 9px 'DM Mono', monospace"
  g.fillStyle = style.sub
  g.fillText(
    `${o.mode === 'coop' ? '4 POSES EACH · ' : '4 POSES · '}1 SONG`,
    W / 2,
    fy + 112,
  )
  if (o.showDate)
    g.fillText(readableDate(date), W / 2, fy + 128)
  drawBarcode(g, W / 2, fy + 142)

  g.fillStyle = style.sub
  g.font = "500 8px 'DM Mono', monospace"
  g.fillText('SIDEB STUDIO · EST. 2026', W / 2, fy + m.footer - 6)

  return canvas
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }, 'image/png')
}

export function stripFilename(o: StripInput) {
  const city = (o.mode === 'coop' ? `${o.cityA}-${o.cityB}` : o.cityA) || 'booth'
  return `sideb-${city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
}


/**
 * The Option B output: a single square 1080×1080 album-cover card built from
 * one hero pose, the song's official album thumbnail, the title/artist and the
 * user's favourite lyric stamped at the bottom.
 */
export async function createCoverCanvas(
  o: StripInput,
  hero: string,
  scale = 1,
): Promise<HTMLCanvasElement> {
  try {
    await document.fonts.ready
  } catch {
    /* fonts are optional */
  }
  const W = 1080
  const H = 1080
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  const g = canvas.getContext('2d')!
  g.scale(scale, scale)

  const filter = o.filter
  const grain = o.showGrain && GRAIN_FILTERS.has(filter)

  // Background: editorial cream or velvet, matching the theme.
  const velvet = o.theme === 'velvet'
  if (velvet) {
    const bg = g.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, '#5a0a14')
    bg.addColorStop(0.5, '#6b0f1a')
    bg.addColorStop(1, '#3d060e')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    // fine rib
    g.strokeStyle = 'rgba(255,190,180,0.07)'
    g.lineWidth = 2
    for (let x = 0; x < W; x += 14) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, H)
      g.stroke()
    }
  } else {
    g.fillStyle = '#f6f4ef'
    g.fillRect(0, 0, W, H)
    g.fillStyle = 'rgba(214,205,188,0.3)'
    g.beginPath()
    g.arc(900, 120, 300, 0, Math.PI * 2)
    g.fill()
  }

  // Hero photo, square, full-bleed with a slight letterbox margin.
  const heroImg = await loadImage(hero)
  if (heroImg) {
    g.save()
    g.beginPath()
    g.rect(40, 40, W - 80, H - 80)
    g.clip()
    g.filter = CSS_FILTERS[filter] ?? 'none'
    const scaleHero = Math.max(W / heroImg.width, H / heroImg.height)
    const dw = heroImg.width * scaleHero
    const dh = heroImg.height * scaleHero
    g.drawImage(heroImg, (W - dw) / 2, (H - dh) / 2, dw, dh)
    g.filter = 'none'
    g.restore()
  } else {
    g.fillStyle = '#1d1d1d'
    g.fillRect(40, 40, W - 80, H - 80)
  }

  // Vignette to seat the photo.
  const vig = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75)
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, 'rgba(0,0,0,0.45)')
  g.fillStyle = vig
  g.fillRect(0, 0, W, H)

  // Official album thumbnail, top-left over the photo.
  const art = o.track?.artworkUrl ? await loadImage(o.track.artworkUrl, true) : null
  const size = 190
  const ax = 80
  const ay = 80
  if (art) {
    g.save()
    g.beginPath()
    g.roundRect(ax, ay, size, size, 14)
    g.clip()
    drawCover(g, art, ax, ay, size, size)
    g.restore()
    g.strokeStyle = 'rgba(255,255,255,0.85)'
    g.lineWidth = 2
    g.strokeRect(ax + 1, ay + 1, size - 2, size - 2)
  }

  // Track title + artist, lower-left of the photo area.
  g.textAlign = 'left'
  g.fillStyle = '#ffffff'
  g.font = "500 44px 'Instrument Serif', Georgia, serif"
  g.shadowColor = 'rgba(0,0,0,0.55)'
  g.shadowBlur = 12
  const tw = W - 180
  g.fillText(fitText(g, o.track?.title ?? 'SideB', tw), ax, ay + size + 70)
  g.shadowBlur = 0
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.font = "500 20px 'DM Mono', monospace"
  g.fillText(fitText(g, (o.track?.artist ?? 'SIDEB').toUpperCase(), tw), ax, ay + size + 104)

  // Favorite lyric, stamped at the bottom on a band.
  const bandTop = H - 250
  const band = g.createLinearGradient(0, bandTop - 40, 0, H)
  band.addColorStop(0, 'rgba(0,0,0,0)')
  band.addColorStop(1, velvet ? 'rgba(20,4,8,0.82)' : 'rgba(20,16,10,0.78)')
  g.fillStyle = band
  g.fillRect(0, bandTop - 40, W, H - bandTop + 40)

  g.textAlign = 'left'
  g.fillStyle = velvet ? 'rgba(255,225,215,0.9)' : '#2a241d'
  g.font = "italic 400 36px 'Instrument Serif', Georgia, serif"
  const lyric = o.lyric || '“No lyric for this one.”'
  const maxW = W - 170
  const wrapped = wrapText(g, lyric, maxW, 3)
  let ly = bandTop + 40
  for (const l of wrapped) {
    g.fillText(l, ax, ly)
    ly += 44
  }

  // SIDEB mark.
  g.fillStyle = velvet ? 'rgba(255,225,215,0.75)' : '#3a352e'
  g.font = "500 14px 'DM Mono', monospace"
  g.fillText('S I D E B  ·  THE PRIMA TAPES', ax, H - 60)

  if (grain) {
    for (let i = 0; i < 9000; i++) {
      const dark = (Math.random() * 2 | 0) === 0
      g.fillStyle = dark ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)'
      g.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2)
    }
  }

  return canvas
}

function wrapText(
  g: CanvasRenderingContext2D,
  text: string,
  max: number,
  maxLines: number,
): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w
    if (g.measureText(test).width > max && cur) {
      lines.push(cur)
      cur = w
    } else {
      cur = test
    }
    if (lines.length === maxLines - 1 && g.measureText(`${cur} ${words.slice(words.indexOf(w) + 1).join(' ')}`).width > max) {
      break
    }
  }
  if (cur) lines.push(cur)
  return lines.slice(0, maxLines)
}

export async function createWallpaperCanvas(
  o: StripInput,
  scale = 1,
): Promise<HTMLCanvasElement> {
  const strip = await createStripCanvas(o, 1)
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  const g = canvas.getContext('2d')!
  g.scale(scale, scale)

  const velvet = o.theme === 'velvet'
  if (velvet) {
    const bg = g.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, '#4d0912')
    bg.addColorStop(0.55, '#6b0f1a')
    bg.addColorStop(1, '#3d060e')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.strokeStyle = 'rgba(255,190,180,0.07)'
    g.lineWidth = 2
    for (let x = 0; x < W; x += 16) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, H)
      g.stroke()
    }
    g.fillStyle = 'rgba(255,205,190,0.9)'
  } else {
    g.fillStyle = '#f6f4ef'
    g.fillRect(0, 0, W, H)
    g.fillStyle = 'rgba(214,205,188,0.35)'
    g.beginPath()
    g.arc(880, 250, 240, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#141210'
  }

  g.textAlign = 'center'
  g.font = "400 84px 'Instrument Serif', Georgia, serif"
  g.fillText('SIDEB', W / 2, 190)
  g.font = "500 14px 'DM Mono', monospace"
  g.globalAlpha = 0.65
  g.fillText('4 POSES · 1 SONG · 2 CITIES', W / 2, 232)
  g.globalAlpha = 1

  const maxW = 720
  const maxH = 1320
  const s = Math.min(maxW / strip.width, maxH / strip.height)
  const dw = strip.width * s
  const dh = strip.height * s
  const dx = (W - dw) / 2
  const dy = 320 + (maxH - dh) / 2
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.4)'
  g.shadowBlur = 48
  g.shadowOffsetY = 26
  g.drawImage(strip, dx, dy, dw, dh)
  g.restore()

  g.fillStyle = velvet ? 'rgba(255,225,215,0.85)' : '#3a352e'
  g.font = "italic 400 30px 'Instrument Serif', Georgia, serif"
  const line =
    o.mode === 'coop'
      ? `${o.cityA || 'Somewhere'} — ${o.cityB || 'Elsewhere'}`
      : o.cityA || 'Somewhere'
  g.fillText(line, W / 2, dy + dh + 78)
  g.font = "500 12px 'DM Mono', monospace"
  g.globalAlpha = 0.6
  g.fillText(
    o.showDate ? readableDate(o.date ?? new Date()) : 'SIDEB STUDIO',
    W / 2,
    dy + dh + 108,
  )
  g.globalAlpha = 1
  g.font = "500 10px 'DM Mono', monospace"
  g.globalAlpha = 0.4
  g.fillText('PHOTOBOOTH FOR TWO CITIES', W / 2, H - 52)
  g.globalAlpha = 1
  return canvas
}

/**
 * The CD Album Case reveal: four captured frames stacked into a vertical strip
 * inside an intricate white crochet lace border, rendered at print resolution
 * for the "save this strip" download.
 */
export async function createLaceStripCanvas(
  poses: string[],
  meta: {
    title?: string
    artist?: string
    name?: string
    city?: string
    date?: Date
  } = {},
  scale = 1,
): Promise<HTMLCanvasElement> {
  try {
    await document.fonts.ready
  } catch {
    /* fonts are optional */
  }

  const W = 1080
  const frameW = 800
  const frameH = 800
  const gap = 28
  const padX = (W - frameW) / 2
  const top = 138
  const footer = 148
  const H = top + 4 * frameH + 3 * gap + footer

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  const g = canvas.getContext('2d')!
  g.scale(scale, scale)

  const lace = '#fbf7ee'
  const hole = 'rgba(196, 182, 158, 0.55)'
  const ink = '#4a4033'
  const sub = '#8b7b63'

  // Lace card body with a soft drop shadow.
  g.save()
  g.shadowColor = 'rgba(30, 8, 12, 0.45)'
  g.shadowBlur = 34
  g.shadowOffsetY = 12
  g.fillStyle = lace
  g.beginPath()
  g.roundRect(26, 26, W - 52, H - 52, 26)
  g.fill()
  g.restore()

  // Crocheted scallops all the way around the card.
  const scallop = 23
  g.fillStyle = lace
  for (let x = 26 + scallop; x <= W - 26 - scallop; x += scallop * 2) {
    for (const y of [26, H - 26]) {
      g.beginPath()
      g.arc(x, y, scallop, 0, Math.PI * 2)
      g.fill()
    }
  }
  for (let y = 26 + scallop; y <= H - 26 - scallop; y += scallop * 2) {
    for (const x of [26, W - 26]) {
      g.beginPath()
      g.arc(x, y, scallop, 0, Math.PI * 2)
      g.fill()
    }
  }

  // Lace eyelets: a ring of small punched holes just inside the edge.
  g.fillStyle = hole
  for (let x = 58; x <= W - 58; x += 20) {
    for (const y of [58, H - 58]) {
      g.beginPath()
      g.arc(x, y, 2.6, 0, Math.PI * 2)
      g.fill()
    }
  }
  for (let y = 58; y <= H - 58; y += 20) {
    for (const x of [58, W - 58]) {
      g.beginPath()
      g.arc(x, y, 2.6, 0, Math.PI * 2)
      g.fill()
    }
  }

  // Inner stitched frame.
  g.strokeStyle = 'rgba(150, 132, 106, 0.45)'
  g.lineWidth = 1.6
  g.setLineDash([7, 6])
  g.strokeRect(78, 78, W - 156, H - 156)
  g.setLineDash([])

  const images = await Promise.all(
    [0, 1, 2, 3].map((i) => loadImage(poses[i] ?? '')),
  )

  for (let i = 0; i < 4; i++) {
    const x = padX
    const y = top + i * (frameH + gap)
    g.save()
    g.beginPath()
    g.rect(x, y, frameW, frameH)
    g.clip()
    if (images[i]) {
      g.filter = 'none'
      drawCover(g, images[i]!, x, y, frameW, frameH)
    } else {
      g.fillStyle = '#1c1a17'
      g.fillRect(x, y, frameW, frameH)
    }
    g.restore()

    // Thin cream mat + fine hairline around each print.
    g.strokeStyle = 'rgba(255, 253, 246, 0.9)'
    g.lineWidth = 8
    g.strokeRect(x + 4, y + 4, frameW - 8, frameH - 8)
    g.strokeStyle = 'rgba(70, 58, 44, 0.28)'
    g.lineWidth = 1
    g.strokeRect(x + 0.5, y + 0.5, frameW - 1, frameH - 1)

    g.font = "500 16px 'DM Mono', monospace"
    g.fillStyle = 'rgba(251, 247, 238, 0.78)'
    g.textAlign = 'right'
    g.fillText(
      `0${i + 1}`,
      x + frameW - 22,
      y + frameH - 20,
    )
    g.textAlign = 'left'
  }

  // Footer lettering.
  const fy = top + 4 * frameH + 3 * gap
  g.textAlign = 'center'
  g.fillStyle = ink
  g.font = "500 30px 'Instrument Serif', Georgia, serif"
  g.fillText('S I D E B', W / 2, fy + 52)
  g.fillStyle = sub
  g.font = "500 12px 'DM Mono', monospace"
  const title = meta.title ? `“${meta.title}”` : 'CD ALBUM CASE'
  g.fillText(title.toUpperCase().slice(0, 52), W / 2, fy + 78)
  g.font = "400 20px 'Instrument Serif', Georgia, serif"
  const place = [meta.name, meta.city].filter(Boolean).join(' · ') || 'SOMEWHERE'
  g.fillText(place, W / 2, fy + 106)
  g.fillStyle = sub
  g.font = "500 11px 'DM Mono', monospace"
  g.fillText('4 POSES · 1 SONG · EST. 2026', W / 2, fy + 130)

  return canvas
}
