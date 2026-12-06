import { describe, expect, test } from 'bun:test'
import { handPickedTracks } from '../src/shared/handpicked'
import { LANE_ORDER, laneTracks } from '../src/shared/lanes'

describe('handpicked shelf', () => {
  test('is never empty and every track is playable', () => {
    const tracks = handPickedTracks()
    expect(tracks.length).toBeGreaterThan(50)
    expect(
      tracks.every(
        (track) =>
          Boolean(track.title) &&
          Boolean(track.artist) &&
          Boolean(track.artworkUrl) &&
          Boolean(track.previewUrl),
      ),
    ).toBe(true)
  })

  test('leads with Don Toliver, Afrobeats, K-pop and Latin', () => {
    const firstPage = handPickedTracks()
      .slice(0, 6)
      .map((track) => track.artist)
      .join(' | ')
    expect(firstPage).toContain('Don Toliver')
    expect(firstPage).toMatch(/Burna Boy|Asake|Davido|Wizkid/)
    expect(firstPage).toMatch(/Jung Kook|BTS|BLACKPINK|LISA/)
    expect(firstPage).toMatch(/Bad Bunny|Peso Pluma|KAROL G/)

    const artists = handPickedTracks()
      .slice(0, 120)
      .map((track) => track.artist.toLowerCase())
      .join(' | ')
    expect(artists).toMatch(/asake|davido|burna boy|oxlade|ruger|omah lay/)
    expect(artists).toMatch(/jung kook|bts|blackpink|lisa|newjeans|stray kids/)
    expect(artists).toMatch(/bad bunny|peso pluma|karol g|j balvin|rauw alejandro/)
  })
})

describe('lanes', () => {
  test('include K-pop and Latin with real tracks', () => {
    expect(LANE_ORDER).toContain('kpop')
    expect(LANE_ORDER).toContain('latin')
    expect(laneTracks('kpop').length).toBeGreaterThan(0)
    expect(laneTracks('latin').length).toBeGreaterThan(0)
    expect(laneTracks('afrobeats').length).toBeGreaterThan(0)
  })
})
