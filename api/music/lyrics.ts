import type { VercelRequest, VercelResponse } from '../_types.js'
import { fetchLyrics } from '../../src/shared/itunes.js'

const param = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value ?? '').trim()

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  const title = param(req.query.title).slice(0, 120)
  const artist = param(req.query.artist).slice(0, 120)
  if (!title || !artist) {
    res.status(200).json({ syncedLyrics: '', plainLyrics: '', instrumental: false })
    return
  }
  try {
    const lyrics = await fetchLyrics({
      title,
      artist,
      album: param(req.query.album).slice(0, 120),
      duration: Number(param(req.query.duration)) || 0,
    })
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
    res.status(200).json(lyrics)
  } catch {
    // If lrclib.net or iTunes is unreachable, return empty lyrics
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
    res.status(200).json({ syncedLyrics: '', plainLyrics: '', instrumental: false })
  }
}