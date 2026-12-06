import type { VercelRequest, VercelResponse } from '../_types.js'
import { artistPicks } from '../../src/shared/lanes.js'

const nameFromRequest = (req: VercelRequest): string => {
  const query = req.query.artist
  const fromQuery = (Array.isArray(query) ? query[0] : query ?? '').trim()
  if (fromQuery) return fromQuery.slice(0, 120)

  // Some clients call /api/music/artist/<name>; Vercel hands us the full URL.
  try {
    const pathname = new URL(req.url || '', 'http://localhost').pathname
    const match = pathname.match(/\/api\/music\/artist\/(.+)$/)
    if (match) return decodeURIComponent(match[1].replace(/\+/g, ' ')).slice(0, 120)
  } catch {
    /* fall through */
  }
  return ''
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const artist = nameFromRequest(req)
  if (!artist) {
    res.status(200).json({ tracks: [] })
    return
  }

  // Live lookup with the bundled catalog as fallback.
  const tracks = await artistPicks(artist)

  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({ tracks })
}
