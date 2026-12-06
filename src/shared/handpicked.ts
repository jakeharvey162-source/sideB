import { HAND_PICKED_IDS } from './catalog-additions.js'
import { SEARCH_CATALOG } from './search-catalog.js'
import type { Track } from './types.js'

type CatalogEntry = (typeof SEARCH_CATALOG)[number]

const toTrack = (entry: CatalogEntry): Track => ({
  id: `itunes-${entry.id}`,
  title: entry.title.slice(0, 120),
  artist: entry.artist.slice(0, 120),
  album: entry.album.slice(0, 120),
  artworkUrl: entry.art,
  previewUrl: entry.p,
  duration: Math.round(entry.d || 0),
  syncedLyrics: '',
})

/**
 * Opening line-up: one song from each of these artists before any second
 * songs, so the first page mixes Don Toliver, Afrobeats, K-pop and Latin.
 */
const HERO_ARTISTS = [
  'Don Toliver',
  'Burna Boy',
  'Jung Kook',
  'Bad Bunny',
  'BLACKPINK',
  'Asake',
  'BTS',
  'Peso Pluma',
  'Davido',
  'LISA',
  'KAROL G',
  'Wizkid',
  'NewJeans',
  'Rauw Alejandro',
  'Rema',
  'Stray Kids',
  'Feid',
  'Tems',
  'TWICE',
  'ROSALÍA',
  'Ayra Starr',
  'SEVENTEEN',
  'J Balvin',
  'Fireboy DML',
  'aespa',
  'Maluma',
  'OMAH LAY',
  'IVE',
  'JENNIE',
  'Oxlade',
]

/**
 * The handpicked shelf, always available: no network, database or API key.
 * Newer artists (Don Toliver, Afrobeats, K-pop, Latin) come first, then the
 * rest of the verified catalog. Every track has artwork and a preview.
 */
export function handPickedTracks(limit = 240): Track[] {
  const byId = new Map<number, CatalogEntry>()
  for (const entry of SEARCH_CATALOG) byId.set(entry.id, entry)

  const seen = new Set<number>()
  const tracks: Track[] = []
  const push = (entry: CatalogEntry | undefined) => {
    if (!entry || seen.has(entry.id) || !entry.art || !entry.p) return
    seen.add(entry.id)
    tracks.push(toTrack(entry))
  }

  const byArtist = new Map<string, CatalogEntry[]>()
  for (const entry of SEARCH_CATALOG) {
    const list = byArtist.get(entry.artist) ?? []
    list.push(entry)
    byArtist.set(entry.artist, list)
  }
  // One track per artist first, then the second tracks, then the rest.
  for (let round = 0; round < 2; round++) {
    for (const artist of HERO_ARTISTS) push(byArtist.get(artist)?.[round])
  }

  for (const id of HAND_PICKED_IDS) push(byId.get(id))
  for (const entry of SEARCH_CATALOG) push(entry)
  return tracks.slice(0, Math.max(1, limit))
}
