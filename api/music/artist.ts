import type { VercelRequest, VercelResponse } from '../_types'
import { SEARCH_CATALOG } from '../../src/shared/search-catalog'
import type { Track } from '../../src/shared/types'

// Map a SEARCH_CATALOG entry to a Track-compatible object
const toTrack = (entry: { id: number; title: string; artist: string; album: string; art: string; p: string; d: number }): Track => ({
  id: `itunes-${entry.id}`,
  title: entry.title.slice(0, 120),
  artist: entry.artist.slice(0, 120),
  album: (entry.album ?? '').slice(0, 120),
  artworkUrl: entry.art ?? '',
  previewUrl: entry.p ?? '',
  duration: Math.round(entry.d ?? 0),
  syncedLyrics: '',
})

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const artist = req.query.artist as string | undefined
  if (!artist) {
    res.status(200).json({ tracks: [] })
    return
  }

  // Try to find artist in the bundled catalog
  const artistKey = artist.toLowerCase().replace(/\s+/g, ' ')
  const matching = SEARCH_CATALOG.filter(
    (entry) => entry.artist.toLowerCase().replace(/\s+/g, ' ') === artistKey
  )

  const tracks: Track[] = matching
    .filter((entry) => entry.art && entry.p) // must have artwork + preview
    .slice(0, 12)
    .map((entry) => toTrack(entry))

  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({ tracks })
}