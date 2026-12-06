import type { VercelRequest, VercelResponse } from '../_types.js'
import { handPickedTracks } from '../../src/shared/handpicked.js'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  // Bundled verified tracks, so the shelf never depends on a live iTunes call.
  const tracks = handPickedTracks()

  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({ tracks })
}
