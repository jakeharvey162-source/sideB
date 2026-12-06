import { MAX_LYRICS } from './session.js'
import type { Track } from './types.js'

const USER_AGENT = 'SideB/1.0 (photobooth for two cities)'

async function getJsonOnce<T>(url: string, timeout = 8000): Promise<T | null> {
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

/**
 * One fetch with a couple of retries, so a transient outbound failure (a
 * colo that can't reach iTunes on the first try) doesn't blank an entire
 * response. The final attempt uses the same budget but is retried once more.
 */
async function getJson<T>(url: string, timeout = 8000): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const data = await getJsonOnce<T>(url, timeout)
    if (data) return data
    await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)))
  }
  return null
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

const dedupe = (tracks: (Track | null)[]): Track[] => {
  const seen = new Set<string>()
  return tracks.filter((track): track is Track => {
    if (!track || seen.has(track.id)) return false
    seen.add(track.id)
    return true
  })
}

/**
 * A handpicked shelf so the picker has something before anyone types a query:
 * a mix of eras, moods and artists, including Don Toliver and Ariana Grande.
 * Every entry is a real iTunes track ID, looked up live below so artwork and
 * previews stay current. The order is the order shown.
 */
export const CURATED_SONGS: { trackId: number; title: string; artist: string }[] = [
  // Don Toliver
  { trackId: 1589899795, title: 'You (feat. Travis Scott)', artist: 'Don Toliver' },
  { trackId: 1502319171, title: 'No Idea', artist: 'Don Toliver' },
  // The Weeknd
  { trackId: 1499378607, title: 'Blinding Lights', artist: 'The Weeknd' },
  { trackId: 1499386369, title: 'Save Your Tears', artist: 'The Weeknd' },
  { trackId: 1505683980, title: 'Save Your Tears', artist: 'The Weeknd' },
  { trackId: 1563812775, title: 'Save Your Tears (Remix)', artist: 'The Weeknd & Ariana Grande' },
  { trackId: 1603164239, title: 'Take My Breath', artist: 'The Weeknd' },
  { trackId: 1499386363, title: 'In Your Eyes', artist: 'The Weeknd' },
  { trackId: 1440872304, title: 'Die For You', artist: 'The Weeknd' },
  // Ariana Grande
  { trackId: 1537486846, title: 'positions', artist: 'Ariana Grande' },
  { trackId: 1450334169, title: 'thank u, next', artist: 'Ariana Grande' },
  { trackId: 1440852687, title: 'Break Free (feat. Zedd)', artist: 'Ariana Grande' },
  { trackId: 1440843916, title: 'Dangerous Woman', artist: 'Ariana Grande' },
  { trackId: 1440852549, title: 'Problem (feat. Iggy Azalea)', artist: 'Ariana Grande' },
  { trackId: 1440843937, title: 'Greedy', artist: 'Ariana Grande' },
  { trackId: 1725913689, title: "we can't be friends (wait for your love)", artist: 'Ariana Grande' },
  // Dua Lipa
  { trackId: 1538003843, title: 'Levitating', artist: 'Dua Lipa' },
  { trackId: 1532788352, title: 'Levitating (feat. DaBaby)', artist: 'Dua Lipa' },
  { trackId: 1714502827, title: 'Houdini', artist: 'Dua Lipa' },
  { trackId: 1727526894, title: 'Training Season', artist: 'Dua Lipa' },
  // Olivia Rodrigo
  { trackId: 1560735480, title: 'drivers license', artist: 'Olivia Rodrigo' },
  { trackId: 1582277652, title: 'good 4 u', artist: 'Olivia Rodrigo' },
  { trackId: 1736995100, title: 'vampire', artist: 'Olivia Rodrigo' },
  // Billie Eilish
  { trackId: 1450695739, title: 'bad guy', artist: 'Billie Eilish' },
  { trackId: 1584262469, title: 'Happier Than Ever (Edit)', artist: 'Billie Eilish' },
  { trackId: 1564531181, title: 'Therefore I Am', artist: 'Billie Eilish' },
  // SZA
  { trackId: 1657869393, title: 'Kill Bill', artist: 'SZA' },
  { trackId: 1658650499, title: 'Snooze', artist: 'SZA' },
  { trackId: 1239977724, title: 'Normal Girl', artist: 'SZA' },
  // Doja Cat
  { trackId: 1486465101, title: 'Say So', artist: 'Doja Cat' },
  { trackId: 1577637152, title: 'Kiss Me More (feat. SZA)', artist: 'Doja Cat' },
  { trackId: 1573475837, title: 'Need To Know', artist: 'Doja Cat' },
  { trackId: 1739451025, title: 'Agora Hills', artist: 'Doja Cat' },
  { trackId: 1699832214, title: 'Paint The Town Red', artist: 'Doja Cat' },
  // Harry Styles
  { trackId: 1615585008, title: 'As It Was', artist: 'Harry Styles' },
  { trackId: 1615585006, title: 'Late Night Talking', artist: 'Harry Styles' },
  // Miley Cyrus
  { trackId: 1674691586, title: 'Flowers', artist: 'Miley Cyrus' },
  // Taylor Swift
  { trackId: 1649434293, title: 'Anti-Hero', artist: 'Taylor Swift' },
  { trackId: 1468058171, title: 'Cruel Summer', artist: 'Taylor Swift' },
  { trackId: 1440933520, title: 'Style', artist: 'Taylor Swift' },
  // Post Malone
  { trackId: 1477880561, title: 'Circles', artist: 'Post Malone' },
  { trackId: 1477887415, title: 'Sunflower (Spider-Man: Into the Spider-Verse)', artist: 'Post Malone & Swae Lee' },
  { trackId: 1445949267, title: 'Sunflower (Spider-Man: Into the Spider-Verse)', artist: 'Post Malone & Swae Lee' },
  // Selena Gomez
  { trackId: 1506661712, title: 'Lose You To Love Me', artist: 'Selena Gomez' },
  // M83
  { trackId: 1674217008, title: 'Midnight City', artist: 'M83' },
  // The Kid LAROI
  { trackId: 1574968888, title: 'STAY', artist: 'The Kid LAROI & Justin Bieber' },
  { trackId: 1373506303, title: 'Stay', artist: 'Post Malone' },
  // Halsey
  { trackId: 1481418646, title: 'Without Me', artist: 'Halsey' },
  // Shawn Mendes
  { trackId: 1440843848, title: 'Stitches', artist: 'Shawn Mendes' },
  { trackId: 1440892573, title: "There's Nothing Holdin' Me Back", artist: 'Shawn Mendes' },
  // Rihanna
  { trackId: 1441154437, title: 'Umbrella (feat. JAŸ-Z)', artist: 'Rihanna' },
  { trackId: 1440896009, title: 'Only Girl (In The World)', artist: 'Rihanna' },
  // Beyoncé
  { trackId: 201274644, title: 'Crazy in Love (feat. JAŸ-Z)', artist: 'Beyoncé' },
  { trackId: 296016893, title: 'Halo', artist: 'Beyoncé' },
  { trackId: 296016899, title: 'Single Ladies (Put a Ring on It)', artist: 'Beyoncé' },
  // Adele
  { trackId: 1544491998, title: 'Someone Like You', artist: 'Adele' },
  { trackId: 1544491233, title: 'Rolling in the Deep', artist: 'Adele' },
  // Ed Sheeran
  { trackId: 1193701392, title: 'Shape of You', artist: 'Ed Sheeran' },
  { trackId: 1193701400, title: 'Perfect', artist: 'Ed Sheeran' },
  // Bruno Mars / Mark Ronson
  { trackId: 943946671, title: 'Uptown Funk (feat. Bruno Mars)', artist: 'Mark Ronson' },
  { trackId: 573962555, title: 'When I Was Your Man', artist: 'Bruno Mars' },
  // Coldplay
  { trackId: 1122782283, title: 'Yellow', artist: 'Coldplay' },
  { trackId: 1122773680, title: 'Viva La Vida', artist: 'Coldplay' },
  // U2
  { trackId: 1440729860, title: 'With or Without You', artist: 'U2' },
  // Queen
  { trackId: 6781024437, title: 'Bohemian Rhapsody', artist: 'Queen' },
  // Nirvana
  { trackId: 1440783625, title: 'Smells Like Teen Spirit', artist: 'Nirvana' },
  // Radiohead
  { trackId: 1679849823, title: 'Creep (Acoustic)', artist: 'Radiohead' },
  // Vampire Weekend
  { trackId: 270425151, title: 'A-Punk', artist: 'Vampire Weekend' },
  // Tame Impala
  { trackId: 1440826312, title: 'Elephant', artist: 'Tame Impala' },
  // MGMT
  { trackId: 284741737, title: 'Electric Feel (Justice Remix)', artist: 'MGMT' },
  // Lana Del Rey
  { trackId: 1779781782, title: 'Video Games', artist: 'Lana Del Rey' },
  { trackId: 1440812085, title: 'Summertime Sadness', artist: 'Lana Del Rey' },
  // Frank Ocean
  { trackId: 1146195714, title: 'Pink + White', artist: 'Frank Ocean' },
  { trackId: 1440766128, title: 'Thinkin Bout You', artist: 'Frank Ocean' },
  { trackId: 1799080776, title: 'Best Part (feat. H.E.R.)', artist: 'Daniel Caesar' },
  // Drake
  { trackId: 1406109863, title: "God's Plan", artist: 'Drake' },
  { trackId: 1440841730, title: 'Hotline Bling', artist: 'Drake' },
  { trackId: 1406109901, title: 'In My Feelings', artist: 'Drake' },
  // Travis Scott
  { trackId: 1421658123, title: 'SICKO MODE', artist: 'Travis Scott' },
  // Kendrick Lamar
  { trackId: 1440882165, title: 'HUMBLE.', artist: 'Kendrick Lamar' },
  // Eminem
  { trackId: 1440903439, title: 'Lose Yourself', artist: 'Eminem' },
  { trackId: 1440781847, title: 'Not Afraid', artist: 'Eminem' },
  // Nicki Minaj
  { trackId: 1440910489, title: 'Super Bass', artist: 'Nicki Minaj' },
  { trackId: 1440956801, title: 'Anaconda', artist: 'Nicki Minaj' },
  // Cardi B
  { trackId: 1368105797, title: 'Bodak Yellow', artist: 'Cardi B' },
  // Lil Nas X
  { trackId: 1468166326, title: 'Old Town Road (feat. Billy Ray Cyrus) [Remix]', artist: 'Lil Nas X' },
  // Megan Thee Stallion
  { trackId: 1510818269, title: 'Savage Remix (feat. Beyoncé)', artist: 'Megan Thee Stallion' },
  // Lizzo
  { trackId: 1634655870, title: 'About Damn Time', artist: 'Lizzo' },
  // Missy Elliott
  { trackId: 1264527, title: 'Work It', artist: 'Missy Elliott' },
  // Aaliyah
  { trackId: 1769721513, title: 'One In A Million', artist: 'Aaliyah' },
  // TLC
  { trackId: 298575248, title: 'No Scrubs', artist: 'TLC' },
  // Destiny's Child
  { trackId: 1301495398, title: 'Independent Women, Pt. 1', artist: "Destiny's Child" },
  // Whitney Houston
  { trackId: 840431935, title: 'I Wanna Dance with Somebody (Who Loves Me)', artist: 'Whitney Houston' },
  // Mariah Carey
  { trackId: 190175231, title: 'Fantasy', artist: 'Mariah Carey' },
  // Prince
  { trackId: 1746833079, title: 'When Doves Cry', artist: 'Prince & The Revolution' },
  // Michael Jackson
  { trackId: 269573364, title: 'Billie Jean', artist: 'Michael Jackson' },
  // Madonna
  { trackId: 83445997, title: 'Like a Prayer', artist: 'Madonna' },
  // Bob Marley
  { trackId: 1469575900, title: 'Three Little Birds', artist: 'Bob Marley & The Wailers' },
  // Fleetwood Mac
  { trackId: 202272624, title: 'Dreams', artist: 'Fleetwood Mac' },
  // Outkast
  { trackId: 1774799818, title: 'Hey Ya!', artist: 'Outkast' },
  { trackId: 1536682703, title: 'Rosa Parks', artist: 'Outkast' },
]

export const LOOKUP_BATCH = 60

/**
 * Look up many IDs without ever putting them all in one request: a single
 * large lookup can time out or be rate-limited, and one failure should not
 * empty the whole shelf. Batches run concurrently and are merged, preserving
 * the requested order.
 */
export async function lookupTracks(
  ids: number[],
  limit = 40,
): Promise<Track[]> {
  if (!ids.length) return []
  const unique = Array.from(new Set(ids))
  const batches: number[][] = []
  for (let i = 0; i < unique.length; i += LOOKUP_BATCH)
    batches.push(unique.slice(i, i + LOOKUP_BATCH))

  const position = new Map(unique.map((id, index) => [id, index]))

  const resolved = await Promise.all(
    batches.map(async (batch) => {
      const data = await getJson<LookupResponse>(
        `https://itunes.apple.com/lookup?id=${batch.join(',')}&entity=song`,
      )
      const byId = new Map(
        dedupe((data?.results ?? []).map(toTrack)).map((track) => [track.id, track]),
      )
      return batch
        .map((id) => byId.get(`itunes-${id}`))
        .filter((track): track is Track => Boolean(track))
    }),
  )

  const ordered = resolved
    .flat()
    .sort((a, b) => position.get(Number(a.id.replace('itunes-', ''))) ?? 0)
  return ordered.slice(0, Math.max(limit, ids.length))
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

const toTrackRecord = (r: {
  id: number
  title: string
  artist: string
  album?: string
  art?: string
  p?: string
  d?: number
}): Track => ({
  id: `itunes-${r.id}`,
  title: r.title.slice(0, 120),
  artist: r.artist.slice(0, 120),
  album: (r.album ?? '').slice(0, 120),
  artworkUrl: r.art ?? '',
  previewUrl: r.p ?? '',
  duration: Math.round(r.d ?? 0),
  syncedLyrics: '',
})

import { SEARCH_CATALOG } from './search-catalog.js'
import { TRENDING_FALLBACK } from './trending-fallback.js'

const toTrackFallback = (id: string, r: {
  t: string
  a: string
  al?: string
  art?: string
  p?: string
  d?: number
}): Track => ({
  id: `itunes-${id.replace(/^itunes-/, '')}`,
  title: r.t.slice(0, 120),
  artist: r.a.slice(0, 120),
  album: (r.al ?? '').slice(0, 120),
  artworkUrl: r.art ?? '',
  previewUrl: r.p ?? '',
  duration: Math.round(r.d ?? 0),
  syncedLyrics: '',
})

/**
 * Search with an offline fallback: if iTunes is unreachable from this
 * location, match the query against a bundled catalog of well-known songs so
 * the tab still returns real, playable tracks instead of an empty list.
 */
export async function searchTracksWithFallback(
  term: string,
  limit = 12,
): Promise<Track[]> {
  const live = await searchTracks(term, limit)
  if (live.length) return live
  const want = term.trim().toLowerCase()
  if (!want) return []
  return SEARCH_CATALOG.filter((entry) =>
    `${entry.title} ${entry.artist}`.toLowerCase().includes(want),
  )
    .slice(0, limit)
    .map((entry) => toTrackRecord(entry))
}

/**
 * Trending with an offline fallback: if Apple's top-songs feed or the
 * resulting lookup fails, return the bundled recent top songs so the tab is
 * never blank on a location that can't reach Apple.
 */
export async function trendingTracksWithFallback(limit = 12): Promise<Track[]> {
  const live = await trendingTracks(limit)
  if (live.length) return live
  return Object.entries(TRENDING_FALLBACK)
    .slice(0, limit)
    .map(([id, record]) => toTrackFallback(id, record))
}
