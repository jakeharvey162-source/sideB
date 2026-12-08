import type { FilterId } from './types.js'

/**
 * The live filter engine. One source of truth drives the CSS filter on the
 * mirrored <video> preview and the filter baked into every captured frame, so
 * the live look and the finished photo can never drift apart.
 */
export type FilterSpec = {
  id: FilterId
  /** What the viewer sees in the live pill bar. */
  label: string
  note: string
  /** CSS filter applied to the <video> preview. */
  css: string
  /** Canvas 2D filter baked into a captured frame. */
  ctx: string
  /** A subtle procedural film-grain overlay is mixed into the capture. */
  grain: boolean
  /** The strip frame this filter was made for (matching the 6 picks). */
  frame?: FrameId
}

export type FrameId =
  | 'black'
  | 'white'
  | 'lace'
  | 'checker'
  | 'anime'
  | 'manga'
  | 'sakura'
  | 'neon'

export const FILTERS: FilterSpec[] = [
  {
    id: 'original',
    label: 'Original',
    note: 'True colour',
    css: 'none',
    ctx: 'none',
    grain: false,
    frame: 'checker',
  },
  {
    id: 'bw',
    label: 'Seoul B&W',
    note: 'High-contrast monochrome',
    css: 'grayscale(100%) contrast(135%) brightness(105%)',
    ctx: 'grayscale(100%) contrast(1.35) brightness(1.05)',
    grain: true,
    frame: 'black',
  },
  {
    id: 'vintage',
    label: '90s Warm Film',
    note: 'Sepia and warm contrast',
    css: 'sepia(22%) contrast(112%) saturate(118%) brightness(103%)',
    ctx: 'sepia(0.22) contrast(1.12) saturate(1.18) brightness(1.03)',
    grain: true,
    frame: 'lace',
  },
  {
    id: 'glow',
    label: 'Dreamy Flash',
    note: 'Soft, slightly blown highlights',
    css: 'brightness(112%) contrast(95%) saturate(108%)',
    ctx: 'brightness(1.12) contrast(0.95) saturate(1.08)',
    grain: false,
    frame: 'white',
  },
  {
    id: 'twentyk',
    label: 'Y2K Digicam',
    note: 'Chroma pop and a tilt of hue',
    css: 'contrast(120%) saturate(115%) hue-rotate(-8deg) brightness(102%)',
    ctx: 'contrast(1.2) saturate(1.15) hue-rotate(-8deg) brightness(1.02)',
    grain: false,
    frame: 'checker',
  },
  {
    id: 'faded',
    label: 'Vintage Sepia',
    note: 'Deep sepia, soft contrast',
    css: 'sepia(65%) contrast(110%) brightness(98%)',
    ctx: 'sepia(0.65) contrast(1.1) brightness(0.98)',
    grain: true,
    frame: 'lace',
  },
  {
    id: 'face-paint',
    label: 'Face Paint',
    note: 'AR mirror filter',
    css: 'none',
    ctx: 'none',
    grain: false,
  },
]

export type FilterKey = (typeof FILTERS)[number]['id']

export const CSS_FILTERS: Record<FilterKey, string> = Object.fromEntries(
  FILTERS.map((filter) => [filter.id, filter.css]),
) as Record<FilterKey, string>

export const FILTER_OPTIONS = FILTERS.map((filter) => ({
  id: filter.id,
  label: filter.label,
  note: filter.note,
}))

export const GRAIN_FILTERS: ReadonlySet<FilterKey> = new Set(
  FILTERS.filter((filter) => filter.grain).map((filter) => filter.id),
)

export function filterById(id: string): FilterSpec {
  return FILTERS.find((filter) => filter.id === id) ?? FILTERS[0]
}

/** Procedural film grain, deterministically spread so it is stable per frame. */