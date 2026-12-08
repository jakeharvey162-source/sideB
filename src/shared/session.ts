import type {
  Booth,
  BoothDraft,
  FilterId,
  FrameId,
  Layout,
  Mode,
  ThemeId,
  Track,
} from './types.js'

export const MAX_IMAGE = 180_000
// D1 keeps a single row well under 1 MB; eight frames plus JSON must fit.
export const MAX_TOTAL = 900_000
export const MAX_LYRICS = 20_000
export const SESSION_TTL_SECONDS = 48 * 60 * 60
export const ID_SHAPE = /^[a-z0-9]{6,24}$/

export const MODES: Mode[] = ['solo', 'coop']
export const LAYOUTS: Layout[] = ['strip', 'grid', 'album', 'cdcase']
export const THEMES: ThemeId[] = ['editorial', 'velvet']
export const FILTERS: FilterId[] = [
  'original',
  'bw',
  'vintage',
  'glow',
  'twentyk',
  'faded',
]
export const FRAMES: FrameId[] = [
  'black',
  'white',
  'lace',
  'checker',
  'anime',
  'manga',
  'sakura',
  'neon',
]

const oneOf = <T extends string>(value: unknown, allowed: T[]): T | null =>
  typeof value === 'string' && (allowed as string[]).includes(value)
    ? (value as T)
    : null

export const text = (value: unknown, max: number, fallback = ''): string =>
  typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, max)
    : fallback

const httpUrl = (value: unknown, max = 600): string => {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? trimmed.slice(0, max)
      : ''
  } catch {
    return ''
  }
}

export function readTrack(value: unknown): Track | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const body = value as Record<string, unknown>
  const id = text(body.id, 120)
  const title = text(body.title, 120)
  const artist = text(body.artist, 120)
  if (!id || !title || !artist) return null
  return {
    id,
    title,
    artist,
    album: text(body.album, 120),
    artworkUrl: httpUrl(body.artworkUrl, 800),
    previewUrl: httpUrl(body.previewUrl, 800),
    duration: Math.max(
      0,
      Math.min(3600, Number(body.duration) || 0),
    ),
    syncedLyrics:
      typeof body.syncedLyrics === 'string'
        ? body.syncedLyrics.slice(0, MAX_LYRICS)
        : '',
  }
}

const isPose = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 32 &&
  value.length <= MAX_IMAGE &&
  /^data:image\/(jpeg|jpg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(value)

export const posesOf = (value: unknown): string[] | null =>
  Array.isArray(value) && value.length === 4 && value.every(isPose)
    ? (value as string[])
    : null

const totalBytes = (poses: string[]) =>
  poses.reduce((sum, pose) => sum + pose.length, 0)

export function readDraft(value: unknown): BoothDraft | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const body = value as Record<string, unknown>
  const mode = oneOf(body.mode, MODES)
  const theme = oneOf(body.theme, THEMES)
  const filter = oneOf(body.filter, FILTERS)
  const frame = oneOf(body.frame, FRAMES)
  const layout = oneOf(body.layout, LAYOUTS)
  const posesA = posesOf(body.posesA)
  if (!mode || !layout || !theme || !filter || !frame || !posesA) return null
  if (typeof body.showDate !== 'boolean') return null
  if (typeof body.showCities !== 'boolean') return null
  if (body.showGrain !== undefined && typeof body.showGrain !== 'boolean') return null
  if (totalBytes(posesA) > MAX_TOTAL) return null
  return {
    mode,
    // The album collector footer is a solo layout.
    layout:
      mode === 'coop'
        ? layout === 'album' || layout === 'cdcase'
          ? 'strip'
          : layout
        : layout,
    theme,
    filter,
    frame,
    track: readTrack(body.track),
    cityA: text(body.cityA, 40, 'Somewhere'),
    cityB: text(body.cityB, 40, 'Elsewhere'),
    nameA: text(body.nameA, 24),
    nameB: text(body.nameB, 24),
    showDate: body.showDate,
    showCities: body.showCities,
    showGrain: body.showGrain ?? true,
    partnerMaskDataUrl: '',
    surpriseReveal: false,
    posesA,
  }
}

export type RightHalf = {
  posesB: string[]
  filter: FilterId
  frame: FrameId
  showDate: boolean
  showCities: boolean
  showGrain: boolean
  cityB: string
  nameB: string
}

export function readRightHalf(
  value: unknown,
  existing: Booth,
): RightHalf | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const body = value as Record<string, unknown>
  const posesB = posesOf(body.posesB)
  const filter = oneOf(body.filter, FILTERS)
  const frame = oneOf(body.frame, FRAMES)
  if (!posesB || !filter || !frame) return null
  if (typeof body.showDate !== 'boolean') return null
  if (typeof body.showCities !== 'boolean') return null
  if (body.showGrain !== undefined && typeof body.showGrain !== 'boolean') return null
  if (totalBytes(posesB) + totalBytes(existing.posesA) > MAX_TOTAL) return null
  return {
    posesB,
    filter,
    frame,
    showDate: body.showDate,
    showCities: body.showCities,
    showGrain: body.showGrain ?? true,
    cityB: text(body.cityB, 40, existing.cityB || 'Elsewhere'),
    nameB: text(body.nameB, 24, existing.nameB),
  }
}

export function newSessionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join('')
}

/**
 * Reject anything that is not a complete booth. Used for both the compressed
 * stateless share link and stored records.
 */
export function isBooth(value: unknown): value is Booth {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const booth = value as Record<string, unknown>
  if (typeof booth.id !== 'string' || booth.id.length > 24) return false
  if (!oneOf(booth.mode, MODES) || !oneOf(booth.layout, LAYOUTS)) return false
  if (!oneOf(booth.theme, THEMES) || !oneOf(booth.filter, FILTERS)) return false
  if (!oneOf(booth.frame, FRAMES)) return false
  if (!posesOf(booth.posesA)) return false
  if (!Array.isArray(booth.posesB) || booth.posesB.length > 4) return false
  if (typeof booth.partnerMaskDataUrl !== 'string') return false
  if (typeof booth.surpriseReveal !== 'boolean') return false
  return true
}
