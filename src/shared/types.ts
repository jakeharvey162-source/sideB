export type Mode = 'solo' | 'coop'
export type Layout = 'strip' | 'grid' | 'album' | 'cdcase'
export type ThemeId = 'editorial' | 'velvet'
export type FilterId =
  | 'original'
  | 'bw'
  | 'vintage'
  | 'glow'
  | 'twentyk'
  | 'faded'
  | 'face-paint'
export type FrameId =
  | 'black'
  | 'white'
  | 'lace'
  | 'checker'
  | 'anime'
  | 'manga'
  | 'sakura'
  | 'neon'

/** A song picked from the iTunes catalogue, or a local upload. */
export type Track = {
  id: string
  title: string
  artist: string
  album: string
  artworkUrl: string
  previewUrl: string
  duration: number
  syncedLyrics: string
  lyric?: string
}

export type Booth = {
  id: string
  mode: Mode
  layout: Layout
  theme: ThemeId
  track: Track | null
  filter: FilterId
  frame: FrameId
  cityA: string
  cityB: string
  nameA: string
  nameB: string
  showDate: boolean
  showCities: boolean
  showGrain: boolean
  partnerMaskDataUrl: string
  surpriseReveal: boolean
  posesA: string[]
  posesB: string[]
  createdAt: number
  updatedAt: number
}

export type BoothDraft = Omit<
  Booth,
  'id' | 'createdAt' | 'updatedAt' | 'posesB'
> & { posesB?: string[] }

export type BoothResponse = { booth: Booth } | { error: string; stateless?: boolean }
