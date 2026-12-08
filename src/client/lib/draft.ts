import { parseLrc, stripLyric } from '../../shared/lrc'
import type {
  Booth,
  FilterId,
  FrameId,
  Layout,
  Mode,
  ThemeId,
  Track,
} from '../../shared/types'
import type { StripInput } from './strip'

export type Draft = {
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
  countdown: 3 | 5
  partnerMaskDataUrl: string
  surpriseReveal: boolean
}

export const DEFAULT_DRAFT: Draft = {
  mode: 'coop',
  layout: 'strip',
  theme: 'editorial',
  track: null,
  filter: 'original',
  frame: 'black',
  cityA: 'Johannesburg',
  cityB: 'Seoul',
  nameA: '',
  nameB: '',
  showDate: true,
  showCities: true,
  showGrain: true,
  countdown: 5,
  partnerMaskDataUrl: '',
  surpriseReveal: false,
}

export const FILTER_OPTIONS: {
  id: FilterId
  label: string
  note: string
}[] = [
  { id: 'original', label: 'Original colour', note: 'As the lens saw it' },
  { id: 'bw', label: 'High-contrast B&W', note: 'Flash-lit classic' },
  { id: 'vintage', label: 'Warm vintage film', note: 'Expired 35mm' },
  { id: 'glow', label: 'Soft glow', note: 'Dreamy bloom' },
]

export const FRAME_OPTIONS: { id: FrameId; label: string; note: string }[] = [
  { id: 'black', label: 'Classic black', note: 'White ink' },
  { id: 'white', label: 'Pure white', note: 'Black ink' },
  { id: 'lace', label: 'Vintage lace', note: 'Scalloped edge' },
  { id: 'checker', label: 'Checkered Y2K', note: 'Pink chrome' },
  { id: 'anime', label: 'Anime Dawn', note: 'Pastel sky, speed lines' },
  { id: 'manga', label: 'Manga Page', note: 'Halftone screentone' },
  { id: 'sakura', label: 'Sakura Petals', note: 'Washi and blossom' },
  { id: 'neon', label: 'Neon Tokyo', note: 'Magenta grid at night' },
]

export const LAYOUT_OPTIONS: { id: Layout; label: string; note: string }[] = [
  { id: 'strip', label: 'Vertical 1×4', note: 'The classic strip' },
  { id: 'grid', label: 'Grid 2×2', note: 'Fridge magnet' },
  { id: 'album', label: 'Music album', note: 'Cover art in the footer' },
  { id: 'cdcase', label: 'CD Album Case', note: 'Solo · square case + spinning disc' },
]

export const THEME_OPTIONS: {
  id: ThemeId
  label: string
  note: string
}[] = [
  {
    id: 'editorial',
    label: 'Editorial Minimal',
    note: 'Cream paper, bold serif, lyrics in the margin',
  },
  {
    id: 'velvet',
    label: 'Velvet CD Studio',
    note: 'Crimson curtain, silver disc, slow spin',
  },
]

export function draftFromBooth(booth: Booth): Draft {
  return {
    mode: booth.mode,
    layout: booth.layout,
    theme: booth.theme,
    track: booth.track ?? null,
    filter: booth.filter,
    frame: booth.frame,
    cityA: booth.cityA,
    cityB: booth.cityB,
    nameA: booth.nameA,
    nameB: booth.nameB,
    showDate: booth.showDate,
    showCities: booth.showCities,
    showGrain:
      booth.showGrain === undefined ? true : booth.showGrain,
    countdown: 5,
    partnerMaskDataUrl: booth.partnerMaskDataUrl || '',
    surpriseReveal: booth.surpriseReveal || false,
  }
}

export function stripInput(
  draft: Draft,
  poses: string[],
  date = new Date(),
): StripInput {
  return {
    mode: draft.mode,
    layout:
      draft.mode === 'coop'
        ? 'strip'
        : draft.layout === 'cdcase'
          ? 'cdcase'
          : draft.layout,
    theme: draft.theme,
    filter: draft.filter,
    frame: draft.frame,
    cityA: draft.cityA || 'Somewhere',
    cityB: draft.cityB || 'Elsewhere',
    nameA: draft.nameA,
    nameB: draft.nameB,
    showDate: draft.showDate,
    showCities: draft.showCities,
    showGrain: draft.showGrain,
    track: draft.track,
    lyric: stripLyric(parseLrc(draft.track?.syncedLyrics)),
    poses,
    date,
  }
}

export const POSE_PROMPTS = [
  'Look straight into the lens',
  'A hand on your heart',
  'One loose peace sign',
  'Blow a kiss — or your best face',
]
