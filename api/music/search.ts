import type { VercelRequest, VercelResponse } from '../_types.js'
import { searchTracksWithFallback } from '../../src/shared/itunes.js'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  const value = req.query.q
  const term = (Array.isArray(value) ? value[0] : value ?? '').trim().slice(0, 80)
  if (term.length < 2) {
    res.status(200).json({ tracks: [] })
    return
  }
  const tracks = await searchTracksWithFallback(term, 30)
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({ tracks })
}