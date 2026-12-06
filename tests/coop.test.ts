import { describe, expect, test } from 'bun:test'
import { decodeCoopBooth, encodeCoopBooth } from '../src/shared/coop'
import type { Booth } from '../src/shared/types'

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** Deterministic base64-looking payload wrapped as a webp data URL (18 KB). */
function makePose(bytes: number, seed: number): string {
  let x = (seed || 1) >>> 0
  let body = ''
  for (let i = 0; i < bytes; i++) {
    x ^= x << 13
    x >>>= 0
    x ^= x >>> 17
    x ^= x << 5
    x >>>= 0
    body += BASE64_ALPHABET[x % 64]
  }
  return `data:image/webp;base64,${body}`
}

function sampleBooth(): Booth {
  const posesA = [1, 2, 3, 4].map((seed) => makePose(18_000, seed))
  return {
    id: 'live',
    mode: 'coop',
    layout: 'strip',
    theme: 'editorial',
    track: {
      id: 'itunes-1',
      title: 'Song',
      artist: 'Artist',
      album: 'Album',
      artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg',
      previewUrl: 'https://audio.example/preview.m4a',
      duration: 30,
      syncedLyrics: '',
    },
    filter: 'original',
    frame: 'black',
    cityA: 'Johannesburg',
    cityB: 'Seoul',
    nameA: 'Mina',
    nameB: '',
    showDate: true,
    showCities: true,
    showGrain: true,
    posesA,
    posesB: [],
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('co-op link payload', () => {
  test('encodes and decodes a four-photo booth', () => {
    const booth = sampleBooth()
    const packed = encodeCoopBooth(booth)
    expect(packed.length).toBeGreaterThan(0)

    const back = decodeCoopBooth(packed)
    expect(back).not.toBeNull()
    expect(back!.posesA).toEqual(booth.posesA)
    expect(back!.posesA.length).toBe(4)
    expect(back!.track?.title).toBe('Song')
    expect(back!.track?.previewUrl).toBe('https://audio.example/preview.m4a')
    expect(back!.cityA).toBe('Johannesburg')
    expect(back!.cityB).toBe('Seoul')
    expect(back!.filter).toBe('original')

    // The compressed payload stays close to the photo bytes themselves.
    const photoChars = booth.posesA.reduce((sum, pose) => sum + pose.length, 0)
    expect(packed.length).toBeLessThan(photoChars * 1.4)
  })

  test('rejects malformed and truncated payloads', () => {
    expect(decodeCoopBooth('')).toBeNull()
    expect(decodeCoopBooth('not-a-coop-payload')).toBeNull()

    const packed = encodeCoopBooth(sampleBooth())
    expect(decodeCoopBooth(packed.slice(0, Math.floor(packed.length / 2)))).toBeNull()
  })
})
