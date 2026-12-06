import type { VercelRequest, VercelResponse } from '../_types.js'
import { LANE_ORDER, laneArtistNames, laneTracks } from '../../src/shared/lanes.js'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({
    lanes: Object.fromEntries(
      LANE_ORDER.map((lane) => [lane, { artists: laneArtistNames(lane) }]),
    ),
    tracks: Object.fromEntries(
      LANE_ORDER.map((lane) => [lane, laneTracks(lane)]),
    ),
  })
}
