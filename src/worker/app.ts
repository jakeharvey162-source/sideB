import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { ensureSchema, readBooth } from './db'
import {
  CURATED_SONGS,
  fetchLyrics,
  lookupTracks,
  searchTracksWithFallback,
  trendingTracksWithFallback,
} from '../shared/itunes'
import { laneArtistNames, laneTracks, artistPicks } from '../shared/lanes'
import { toFallbackTracks } from '../shared/fallback-tracks'
import {
  ID_SHAPE,
  newSessionId,
  readDraft,
  readRightHalf,
} from '../shared/session'
import type { Booth } from '../shared/types'

export type Env = {
  ASSETS: Fetcher
  DB?: D1Database
  APP_ORIGIN?: string
}

const MUSIC_CACHE = 'no-store'
const NO_STORE = 'private, no-store'
const BACK_ROOM =
  'The booth back room is still being set up. Try again soon.'

export function createApp() {
  const app = new Hono<{ Bindings: Env }>()

  app.get('/api/health', (c) => c.json({ ok: true }))

  app.use('/api/sessions', async (c, next) => {
    c.header('Cache-Control', NO_STORE)
    await next()
  })
  app.use('/api/sessions/*', async (c, next) => {
    c.header('Cache-Control', NO_STORE)
    await next()
  })
  app.use(
    '/api/sessions/*',
    bodyLimit({
      maxSize: 4 * 1024 * 1024,
      onError: (c) => c.json({ error: 'That strip is too large.' }, 413),
    }),
  )

  // Hosted builds pin APP_ORIGIN. On previews (and local workers behind a
  // proxy) the request URL is internal, so compare the Origin host with the
  // Host header the edge forwarded. A foreign site cannot forge either.
  const sameOrigin = (request: Request, env: Env) => {
    const originHeader = request.headers.get('Origin')
    if (!originHeader) return false
    try {
      const originHost = new URL(originHeader).host.toLowerCase()
      if (env.APP_ORIGIN) {
        return new URL(env.APP_ORIGIN).host.toLowerCase() === originHost
      }
      const host = request.headers.get('Host') || new URL(request.url).host
      return originHost === host.toLowerCase()
    } catch {
      return false
    }
  }
  app.use('/api/sessions', async (c, next) => {
    if (c.req.method === 'POST' && !sameOrigin(c.req.raw, c.env))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    await next()
  })
  app.use('/api/sessions/:id', async (c, next) => {
    if (c.req.method === 'PUT' && !sameOrigin(c.req.raw, c.env))
      return c.json({ error: 'Cross-origin request refused.' }, 403)
    await next()
  })

  const withDb = async (db: D1Database | undefined) => {
    if (!db) return null
    await ensureSchema(db)
    return db
  }
  const unavailable = (c: { json: (body: unknown, status: 503) => Response }) =>
    c.json({ error: BACK_ROOM }, 503)

  app.get('/api/music/trending', async (c) => {
    const tracks = await trendingTracksWithFallback(12)
    c.header('Cache-Control', MUSIC_CACHE)
    return c.json({ tracks })
  })

  app.get('/api/music/playlist', async (c) => {
    // Prefer a live lookup so artwork/previews stay current, but never let a
    // transient iTunes/colo failure blank the shelf: fall back to the verified
    // bundle for any track the live lookup could not return.
    const live = await lookupTracks(CURATED_SONGS.map((song) => song.trackId))
    const liveIds = new Set(live.map((track) => track.id))
    const merged = new Map(live.map((track) => [track.id, track]))
    for (const track of toFallbackTracks(CURATED_SONGS.map((song) => song.trackId)))
      if (!liveIds.has(track.id)) merged.set(track.id, track)
    c.header('Cache-Control', MUSIC_CACHE)
    return c.json({ tracks: Array.from(merged.values()) })
  })

  const LANE_IDS = ['pop', 'afrobeats', 'hip-hop', 'indie', 'vintage'] as const

  app.get('/api/music/lanes', (c) => {
    c.header('Cache-Control', MUSIC_CACHE)
    return c.json({
      lanes: Object.fromEntries(
        LANE_IDS.map((lane) => [lane, { artists: laneArtistNames(lane) }]),
      ),
      tracks: Object.fromEntries(LANE_IDS.map((lane) => [lane, laneTracks(lane)])),
    })
  })

  app.get('/api/music/artist/:name', async (c) => {
    const name = c.req.param('name').replace(/\+/g, ' ')
    const tracks = await artistPicks(name)
    c.header('Cache-Control', MUSIC_CACHE)
    return c.json({ tracks })
  })

  app.get('/api/music/search', async (c) => {
    const term = (c.req.query('q') || '').trim().slice(0, 80)
    if (term.length < 2) return c.json({ tracks: [] })
    const tracks = await searchTracksWithFallback(term, 30)
    c.header('Cache-Control', MUSIC_CACHE)
    return c.json({ tracks })
  })

  app.get('/api/music/lyrics', async (c) => {
    const title = (c.req.query('title') || '').trim().slice(0, 120)
    const artist = (c.req.query('artist') || '').trim().slice(0, 120)
    if (!title || !artist) return c.json({ syncedLyrics: '', plainLyrics: '' })
    const lyrics = await fetchLyrics({
      title,
      artist,
      album: (c.req.query('album') || '').trim().slice(0, 120),
      duration: Number(c.req.query('duration')) || 0,
    })
    c.header('Cache-Control', MUSIC_CACHE)
    return c.json(lyrics)
  })

  app.post('/api/sessions', async (c) => {
    const db = await withDb(c.env.DB)
    if (!db) return unavailable(c)
    const body = (await c.req.json().catch(() => null)) as {
      booth?: unknown
    } | null
    const draft = readDraft(body?.booth)
    if (!draft)
      return c.json({ error: 'Those booth details are not valid.' }, 400)
    const now = Date.now()
    const booth: Booth = {
      ...draft,
      id: newSessionId(),
      posesB: [],
      createdAt: now,
      updatedAt: now,
    }
    await db
      .prepare(
        'INSERT INTO sessions (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .bind(booth.id, JSON.stringify(booth), now, now)
      .run()
    return c.json({ booth }, 201)
  })

  app.get('/api/sessions/:id', async (c) => {
    const db = await withDb(c.env.DB)
    if (!db) return unavailable(c)
    const id = c.req.param('id')
    if (!ID_SHAPE.test(id)) return c.json({ error: 'Session not found.' }, 404)
    const booth = await readBooth(db, id)
    return booth
      ? c.json({ booth })
      : c.json({ error: 'That booth has already been packed away.' }, 404)
  })

  app.put('/api/sessions/:id', async (c) => {
    const db = await withDb(c.env.DB)
    if (!db) return unavailable(c)
    const id = c.req.param('id')
    if (!ID_SHAPE.test(id)) return c.json({ error: 'Session not found.' }, 404)
    const existing = await readBooth(db, id)
    if (!existing) return c.json({ error: 'Session not found.' }, 404)
    if (existing.posesB.length === 4)
      return c.json({ error: 'This half of the strip is already developed.' }, 409)

    const body = (await c.req.json().catch(() => null)) as unknown
    const right = readRightHalf(body, existing)
    if (!right) return c.json({ error: 'Those booth details are not valid.' }, 400)
    const booth: Booth = { ...existing, ...right, updatedAt: Date.now() }
    await db
      .prepare('UPDATE sessions SET data = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(booth), booth.updatedAt, id)
      .run()
    return c.json({ booth })
  })

  app.notFound((c) =>
    c.req.path === '/api' || c.req.path.startsWith('/api/')
      ? c.json({ error: 'Endpoint not found.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
  )
  app.onError((_error, c) =>
    c.json({ error: 'Something jammed in the booth. Please try again.' }, 500),
  )
  return app
}