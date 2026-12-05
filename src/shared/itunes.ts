import { MAX_LYRICS } from './session'
import type { Track } from './types'

const USER_AGENT = 'SideB/1.0 (photobooth for two cities)'

async function getJson<T>(url: string, timeout = 8000): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: controller.signal,
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

type ITunesSong = {
  kind?: string
  trackId?: number
  trackName?: string
  artistName?: string
  collectionName?: string
  artworkUrl100?: string
  previewUrl?: string
  trackTimeMillis?: number
}

type LookupResponse = { results?: ITunesSong[] }

const artwork600 = (url: string | undefined): string =>
  url ? url.replace(/\d+x\d+bb\.(jpg|png)$/i, '600x600bb.jpg') : ''

function toTrack(song: ITunesSong): Track | null {
  if (!song.trackId || !song.trackName || !song.artistName) return null
  if (song.kind && song.kind !== 'song') return null
  if (!song.previewUrl) return null
  return {
    id: `itunes-${song.trackId}`,
    title: song.trackName.slice(0, 120),
    artist: song.artistName.slice(0, 120),
    album: (song.collectionName ?? '').slice(0, 120),
    artworkUrl: artwork600(song.artworkUrl100),
    previewUrl: song.previewUrl,
    duration: Math.round((song.trackTimeMillis ?? 0) / 1000),
    syncedLyrics: '',
  }
}

/**
 * A handpicked shelf so the picker has something before anyone types a query:
 * a mix of eras, moods and artists, including Don Toliver and Ariana Grande.
 * Every entry is a real iTunes track ID, looked up live below so artwork and
 * previews stay current. The order is the order shown.
 */
export const CURATED_SONGS: { trackId: number; title: string; artist: string }[] = [
  { trackId: 1589899795, title: 'You (feat. Travis Scott)', artist: 'Don Toliver' },
  { trackId: 1538003843, title: 'Levitating', artist: 'Dua Lipa' },
  { trackId: 1532788352, title: 'Levitating (feat. DaBaby)', artist: 'Dua Lipa' },
  { trackId: 1499378607, title: 'Blinding Lights', artist: 'The Weeknd' },
  { trackId: 1505683980, title: 'Save Your Tears', artist: 'The Weeknd' },
  { trackId: 1563812775, title: 'Save Your Tears (Remix)', artist: 'The Weeknd & Ariana Grande' },
  { trackId: 1499386369, title: 'Save Your Tears', artist: 'The Weeknd' },
  { trackId: 1560735480, title: 'drivers license', artist: 'Olivia Rodrigo' },
  { trackId: 1450695739, title: 'bad guy', artist: 'Billie Eilish' },
  { trackId: 1657869393, title: 'Kill Bill', artist: 'SZA' },
  { trackId: 1537486846, title: 'positions', artist: 'Ariana Grande' },
  { trackId: 1450334169, title: 'thank u, next', artist: 'Ariana Grande' },
  { trackId: 1440852687, title: 'Break Free (feat. Zedd)', artist: 'Ariana Grande' },
  { trackId: 1440843916, title: 'Dangerous Woman', artist: 'Ariana Grande' },
  { trackId: 1486465101, title: 'Say So', artist: 'Doja Cat' },
  { trackId: 1577637152, title: 'Kiss Me More (feat. SZA)', artist: 'Doja Cat' },
  { trackId: 1615585008, title: 'As It Was', artist: 'Harry Styles' },
  { trackId: 1674691586, title: 'Flowers', artist: 'Miley Cyrus' },
  { trackId: 1649434293, title: 'Anti-Hero', artist: 'Taylor Swift' },
  { trackId: 1146195714, title: 'Pink + White', artist: 'Frank Ocean' },
  { trackId: 1477880561, title: 'Circles', artist: 'Post Malone' },
  { trackId: 1477887415, title: 'Sunflower (Spider-Man: Into the Spider-Verse)', artist: 'Post Malone & Swae Lee' },
  { trackId: 1506661712, title: 'Lose You To Love Me', artist: 'Selena Gomez' },
  { trackId: 1674217008, title: 'Midnight City', artist: 'M83' },
  { trackId: 1574968888, title: 'STAY', artist: 'The Kid LAROI & Justin Bieber' },
  { trackId: 1481418646, title: 'Without Me', artist: 'Halsey' },
  { trackId: 1440843848, title: 'Stitches', artist: 'Shawn Mendes' },
  { trackId: 1441154437, title: 'Umbrella (feat. JAŸ-Z)', artist: 'Rihanna' },
]

export async function lookupTracks(
  ids: number[],
  limit = 40,
): Promise<Track[]> {
  if (!ids.length) return []
  const data = await getJson<LookupResponse>(
    `https://itunes.apple.com/lookup?id=${ids.join(',')}&entity=song`,
  )
  const byId = new Map(
    dedupe((data?.results ?? []).map(toTrack)).map((track) => [track.id, track]),
  )
  const ordered = ids
    .map((id) => byId.get(`itunes-${id}`))
    .filter((track): track is Track => Boolean(track))
  return ordered.slice(0, Math.max(limit, ids.length))
}

const dedupe = (tracks: (Track | null)[]): Track[] => {
  const seen = new Set<string>()
  return tracks.filter((track): track is Track => {
    if (!track || seen.has(track.id)) return false
    seen.add(track.id)
    return true
  })
}

export async function searchTracks(term: string, limit = 12): Promise<Track[]> {
  const query = new URLSearchParams({
    term,
    media: 'music',
    entity: 'song',
    limit: String(Math.min(25, Math.max(1, limit))),
  })
  const data = await getJson<LookupResponse>(
    `https://itunes.apple.com/search?${query}`,
  )
  return dedupe((data?.results ?? []).map(toTrack)).slice(0, limit)
}

type RssEntry = { id?: { attributes?: { 'im:id'?: string } } }
type RssFeed = { feed?: { entry?: RssEntry[] } }

/** Apple's public top-songs feed, enriched into playable tracks. */
export async function trendingTracks(limit = 12): Promise<Track[]> {
  const feed = await getJson<RssFeed>(
    'https://itunes.apple.com/us/rss/topsongs/limit=25/json',
  )
  const ids = (feed?.feed?.entry ?? [])
    .map((entry) => entry.id?.attributes?.['im:id'])
    .filter((id): id is string => Boolean(id))
    .slice(0, Math.max(limit, 12))
  if (!ids.length) return searchTracks('top hits', limit)
  const data = await getJson<LookupResponse>(
    `https://itunes.apple.com/lookup?id=${ids.join(',')}&entity=song`,
  )
  const byId = new Map(
    dedupe((data?.results ?? []).map(toTrack)).map((track) => [track.id, track]),
  )
  const ordered = ids
    .map((id) => byId.get(`itunes-${id}`))
    .filter((track): track is Track => Boolean(track))
  return (ordered.length ? ordered : Array.from(byId.values())).slice(0, limit)
}

type LrcRecord = {
  syncedLyrics?: string | null
  plainLyrics?: string | null
  instrumental?: boolean
}

export type LyricsResult = {
  syncedLyrics: string
  plainLyrics: string
  instrumental: boolean
}

const emptyLyrics: LyricsResult = {
  syncedLyrics: '',
  plainLyrics: '',
  instrumental: false,
}

/** LRCLIB exact match first, then its search endpoint. */
export async function fetchLyrics(input: {
  title: string
  artist: string
  album?: string
  duration?: number
}): Promise<LyricsResult> {
  if (input.title === 'Local file' || !input.title) return emptyLyrics
  const exact = new URLSearchParams({
    track_name: input.title,
    artist_name: input.artist,
  })
  if (input.album) exact.set('album_name', input.album)
  if (input.duration) exact.set('duration', String(input.duration))
  const direct = await getJson<LrcRecord>(`https://lrclib.net/api/get?${exact}`)
  if (direct?.syncedLyrics || direct?.plainLyrics) {
    return {
      syncedLyrics: (direct.syncedLyrics ?? '').slice(0, MAX_LYRICS),
      plainLyrics: (direct.plainLyrics ?? '').slice(0, MAX_LYRICS),
      instrumental: Boolean(direct.instrumental),
    }
  }
  const loose = new URLSearchParams({
    track_name: input.title,
    artist_name: input.artist,
  })
  const matches = await getJson<LrcRecord[]>(
    `https://lrclib.net/api/search?${loose}`,
  )
  const hit = (matches ?? []).find((record) => record.syncedLyrics)
  if (!hit) return emptyLyrics
  return {
    syncedLyrics: (hit.syncedLyrics ?? '').slice(0, MAX_LYRICS),
    plainLyrics: (hit.plainLyrics ?? '').slice(0, MAX_LYRICS),
    instrumental: Boolean(hit.instrumental),
  }
}
