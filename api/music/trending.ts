import type { VercelRequest, VercelResponse } from '../_types.js'
import { trendingTracksWithFallback } from '../../src/shared/itunes.js'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  const tracks = await trendingTracksWithFallback(30)
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({ tracks })
}