import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Miniflare } from 'miniflare'
import { createApp } from '../src/worker/app'
import type { Env } from '../src/worker/app'

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: 'test-db',
        compatibilityDate: '2026-11-11',
        manifest: {
          mainModule: 'index.js',
          modules: {
            'index.js': {
              type: 'esm',
              contents:
                'export default { fetch() { return new Response("test") } }',
            },
          },
        },
        env: { DB: { type: 'd1', name: 'sessions-test' } },
      },
    },
  ],
  port: 0,
})
let env: Env
beforeAll(async () => {
  const db = await runtime.getD1Database('DB')
  env = {
    DB: db as unknown as D1Database,
    APP_ORIGIN: 'https://booth.example.test',
    ASSETS: {
      fetch: async () => new Response('public page'),
    } as unknown as Fetcher,
  }
}, 20_000)
afterAll(() => runtime.dispose())

const app = createApp()
const pose = (seed: string) =>
  `data:image/webp;base64,${btoa(`sideb-${seed}`.repeat(3))}`

const draft = (overrides: Record<string, unknown> = {}) => ({
  mode: 'coop',
  layout: 'strip',
  theme: 'editorial',
  track: {
    id: 'itunes-1363310482',
    title: 'Call Out My Name',
    artist: 'The Weeknd',
    album: 'My Dear Melancholy,',
    artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/cover/600x600bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/preview.m4a',
    duration: 30,
    syncedLyrics: '[00:27.39]I been tryna call',
  },
  filter: 'original',
  frame: 'black',
  cityA: 'Johannesburg',
  cityB: 'Seoul',
  nameA: 'Mina',
  nameB: 'June',
  showDate: true,
  showCities: true,
  posesA: [pose('a1'), pose('a2'), pose('a3'), pose('a4')],
  ...overrides,
})

const call = (
  path: string,
  method = 'GET',
  body?: unknown,
  origin: string | null = env.APP_ORIGIN!,
) =>
  app.request(
    `https://booth.example.test${path}`,
    {
      method,
      headers: {
        ...(origin ? { Origin: origin } : {}),
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  )

test('creates a session and reads it back with the shared track', async () => {
  const created = await call('/api/sessions', 'POST', { booth: draft() })
  expect(created.status).toBe(201)
  const { booth } = (await created.json()) as {
    booth: {
      id: string
      cityA: string
      track: { title: string; syncedLyrics: string } | null
      posesA: string[]
      posesB: string[]
    }
  }
  expect(booth.id).toMatch(/^[a-z0-9]{6,24}$/)
  expect(booth.posesA).toHaveLength(4)
  expect(booth.posesB).toHaveLength(0)
  expect(booth.track?.title).toBe('Call Out My Name')
  expect(booth.track?.syncedLyrics).toContain('[00:27.39]')

  const read = await call(`/api/sessions/${booth.id}`)
  expect(read.status).toBe(200)
  const loaded = (await read.json()) as {
    booth: { cityA: string; track: { artist: string } | null }
  }
  expect(loaded.booth.cityA).toBe('Johannesburg')
  expect(loaded.booth.track?.artist).toBe('The Weeknd')
})

test('the right half can be developed once, then it is locked', async () => {
  const created = await call('/api/sessions', 'POST', { booth: draft() })
  const { booth } = (await created.json()) as { booth: { id: string } }
  const right = {
    posesB: [pose('b1'), pose('b2'), pose('b3'), pose('b4')],
    cityB: 'Seoul',
    nameB: 'June',
    filter: 'bw',
    frame: 'lace',
    showDate: true,
    showCities: true,
  }
  const saved = await call(`/api/sessions/${booth.id}`, 'PUT', right)
  expect(saved.status).toBe(200)
  const updated = (await saved.json()) as {
    booth: { posesB: string[]; filter: string; cityB: string }
  }
  expect(updated.booth.posesB).toHaveLength(4)
  expect(updated.booth.filter).toBe('bw')
  expect(updated.booth.cityB).toBe('Seoul')

  const second = await call(`/api/sessions/${booth.id}`, 'PUT', right)
  expect(second.status).toBe(409)
})

test('rejects foreign origins, malformed drafts and oversized images', async () => {
  expect(
    (await call('/api/sessions', 'POST', { booth: draft() }, 'https://evil.test'))
      .status,
  ).toBe(403)
  expect((await call('/api/sessions', 'POST', { booth: draft() }, null)).status).toBe(
    403,
  )
  for (const bad of [
    { booth: draft({ mode: 'trio' }) },
    { booth: draft({ layout: 'poster' }) },
    { booth: draft({ posesA: [pose('a1')] }) },
    {
      booth: draft({
        posesA: ['https://example.com/pose.jpg', pose('a2'), pose('a3'), pose('a4')],
      }),
    },
    {
      booth: draft({
        posesA: [pose('x'.repeat(200_000)), pose('a2'), pose('a3'), pose('a4')],
      }),
    },
    { booth: null },
  ]) {
    expect((await call('/api/sessions', 'POST', bad)).status).toBe(400)
  }
})

test('drops unsafe track artwork instead of rejecting the booth', async () => {
  const created = await call('/api/sessions', 'POST', {
    booth: draft({
      track: {
        id: 'itunes-1',
        title: 'Song',
        artist: 'Artist',
        album: '',
        artworkUrl: 'javascript:alert(1)',
        previewUrl: 'javascript:alert(1)',
        duration: 30,
        syncedLyrics: '',
      },
    }),
  })
  expect(created.status).toBe(201)
  const { booth } = (await created.json()) as {
    booth: { track: { artworkUrl: string; previewUrl: string } | null }
  }
  expect(booth.track?.artworkUrl).toBe('')
  expect(booth.track?.previewUrl).toBe('')
})

test('unknown sessions, malformed ids and health endpoints behave', async () => {
  expect((await call('/api/sessions/abcdefghijkl')).status).toBe(404)
  expect((await call('/api/sessions/not-an-id')).status).toBe(404)
  expect((await call('/api/health')).status).toBe(200)
  expect((await call('/api/nothing')).status).toBe(404)
})
