import type { VercelRequest, VercelResponse } from '../_types'
import { bodyOf, sameOrigin } from '../_store'
import { insertSession, sessionsAvailable } from '../_sessions'
import { newSessionId, readDraft } from '../../src/shared/session'
import type { Booth } from '../../src/shared/types'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  if (!sameOrigin(req)) {
    res.status(403).json({ error: 'Cross-origin request refused.' })
    return
  }
  if (!sessionsAvailable()) {
    // No database configured: the client falls back to a compressed link.
    res.status(503).json({
      error: 'No session database is configured.',
      stateless: true,
    })
    return
  }
  const draft = readDraft(bodyOf(req)?.booth)
  if (!draft) {
    res.status(400).json({ error: 'Those booth details are not valid.' })
    return
  }
  const now = Date.now()
  const booth: Booth = {
    ...draft,
    id: newSessionId(),
    posesB: [],
    createdAt: now,
    updatedAt: now,
  }
  if (!(await insertSession(booth))) {
    res.status(503).json({
      error: 'The session database did not answer.',
      stateless: true,
    })
    return
  }
  res.status(201).json({ booth })
}
