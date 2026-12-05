import type { VercelRequest, VercelResponse } from '../_types'
import { bodyOf, sameOrigin } from '../_store'
import { loadSession, saveSession, sessionsAvailable } from '../_sessions'
import { ID_SHAPE, readRightHalf } from '../../src/shared/session'
import type { Booth } from '../../src/shared/types'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  res.setHeader('Cache-Control', 'private, no-store')
  const raw = req.query.id
  const id = (Array.isArray(raw) ? raw[0] : raw ?? '').trim()
  if (!ID_SHAPE.test(id)) {
    res.status(404).json({ error: 'Session not found.' })
    return
  }
  if (!sessionsAvailable()) {
    res.status(503).json({
      error: 'No session database is configured.',
      stateless: true,
    })
    return
  }

  if (req.method === 'GET') {
    const booth = await loadSession(id)
    if (!booth) {
      res.status(404).json({ error: 'That booth has already been packed away.' })
      return
    }
    res.status(200).json({ booth })
    return
  }

  if (req.method !== 'PUT') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  if (!sameOrigin(req)) {
    res.status(403).json({ error: 'Cross-origin request refused.' })
    return
  }
  const existing = await loadSession(id)
  if (!existing) {
    res.status(404).json({ error: 'Session not found.' })
    return
  }
  if (existing.posesB.length === 4) {
    res.status(409).json({ error: 'This half of the strip is already developed.' })
    return
  }
  const right = readRightHalf(bodyOf(req), existing)
  if (!right) {
    res.status(400).json({ error: 'Those booth details are not valid.' })
    return
  }
  const booth: Booth = { ...existing, ...right, updatedAt: Date.now() }
  if (!(await saveSession(booth))) {
    res.status(503).json({ error: 'The session database did not answer.' })
    return
  }
  res.status(200).json({ booth })
}
