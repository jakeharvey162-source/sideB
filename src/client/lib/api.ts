import { handPickedTracks } from '../../shared/handpicked'
import { trendingTracksWithFallback } from '../../shared/itunes'
import {
  artistPicks,
  LANE_ORDER,
  laneArtistNames,
  laneTracks,
} from '../../shared/lanes'
import type { Booth, BoothDraft, Track } from '../../shared/types'

export class ApiError extends Error {
  status: number
  stateless: boolean

  constructor(message: string, status: number, stateless = false) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.stateless = stateless
  }
}

/**
 * Cache-buster for the music shelf. The responses are small JSON from our
 * own Worker and are intentionally not cached (no-store); a unique query
 * still guarantees a stale edge entry for the bare path can never be
 * served to the app, even if an older one exists.
 */
const MUSIC_BUST = new URLSearchParams({ v: '4' })

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store', ...init })
  } catch {
    throw new ApiError('The booth is not answering. Try again in a moment.', 0)
  }
  const body = (await response.json().catch(() => ({}))) as T & {
    error?: string
    stateless?: boolean
  }
  if (!response.ok)
    throw new ApiError(
      body.error || 'The booth jammed. Please try again.',
      response.status,
      Boolean(body.stateless),
    )
  return body
}

const localBooth = (draft: BoothDraft): Booth => {
  const now = Date.now()
  return { ...draft, id: 'live', posesB: [], createdAt: now, updatedAt: now }
}

/**
 * Persist the session when a database answers. When none is configured (or
 * the API is missing) the caller gets the same record back with
 * `stateless: true` and shares it as a compressed link instead.
 */
export async function createSession(
  draft: BoothDraft,
): Promise<{ booth: Booth; stateless: boolean }> {
  try {
    const { booth } = await request<{ booth: Booth }>('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ booth: draft }),
    })
    return { booth, stateless: false }
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.stateless || [0, 404, 405, 501, 503].includes(error.status))
    )
      return { booth: localBooth(draft), stateless: true }
    throw error
  }
}

export function loadSession(id: string) {
  return request<{ booth: Booth }>(`/api/sessions/${id}`)
}

export type RightHalf = {
  posesB: string[]
  cityB: string
  nameB: string
  filter: Booth['filter']
  frame: Booth['frame']
  showDate: boolean
  showCities: boolean
}

export function saveRightHalf(id: string, right: RightHalf) {
  return request<{ booth: Booth }>(`/api/sessions/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(right),
  })
}

export async function trendingTracks(): Promise<Track[]> {
  try {
    const { tracks } = await request<{ tracks: Track[] }>(
      `/api/music/trending?${MUSIC_BUST}`,
    )
    if (tracks?.length) return tracks
  } catch {
    /* bundled fallback below */
  }
  return trendingTracksWithFallback(30)
}

export async function curatedTracks(): Promise<Track[]> {
  try {
    const { tracks } = await request<{ tracks: Track[] }>(
      `/api/music/playlist?${MUSIC_BUST}`,
    )
    if (tracks?.length) return tracks
  } catch {
    /* bundled shelf below */
  }
  return handPickedTracks()
}

export async function searchTracks(term: string): Promise<Track[]> {
  const query = new URLSearchParams({ q: term })
  const { tracks } = await request<{ tracks: Track[] }>(
    `/api/music/search?${query}`,
  )
  return tracks ?? []
}

export type LaneInfo = { artists: string[] }

const bundledLanes = (): {
  lanes: Record<string, LaneInfo>
  tracks: Record<string, Track[]>
} => ({
  lanes: Object.fromEntries(
    LANE_ORDER.map((lane) => [lane, { artists: laneArtistNames(lane) }]),
  ),
  tracks: Object.fromEntries(LANE_ORDER.map((lane) => [lane, laneTracks(lane)])),
})

export async function lanes(): Promise<{
  lanes: Record<string, LaneInfo>
  tracks: Record<string, Track[]>
}> {
  try {
    const body = await request<{
      lanes: Record<string, LaneInfo>
      tracks: Record<string, Track[]>
    }>(`/api/music/lanes?${MUSIC_BUST}`)
    if (Object.keys(body.tracks ?? {}).length)
      return { lanes: body.lanes ?? {}, tracks: body.tracks ?? {} }
  } catch {
    /* bundled lanes below */
  }
  return bundledLanes()
}

export async function artistLaneTracks(artist: string): Promise<Track[]> {
  try {
    const query = new URLSearchParams({ artist })
    const { tracks } = await request<{ tracks: Track[] }>(
      `/api/music/artist?${query}`,
    )
    if (tracks?.length) return tracks
  } catch {
    /* bundled line-up below */
  }
  return artistPicks(artist)
}

export async function loadLyrics(track: Track): Promise<string> {
  const query = new URLSearchParams({
    title: track.title,
    artist: track.artist,
    album: track.album,
    duration: String(track.duration),
  })
  try {
    const body = await request<{ syncedLyrics?: string }>(
      `/api/music/lyrics?${query}`,
    )
    if (body.syncedLyrics) return body.syncedLyrics
  } catch {
    /* fall through to a direct LRCLIB lookup */
  }
  // Direct LRCLIB fallback so lyrics still arrive when the serverless route is
  // unavailable (e.g. Vercel without the /api functions).
  try {
    const exact = new URLSearchParams({
      track_name: track.title,
      artist_name: track.artist,
    })
    if (track.album) exact.set('album_name', track.album)
    if (track.duration) exact.set('duration', String(track.duration))
    const direct = await fetch(`https://lrclib.net/api/get?${exact}`, {
      headers: { Accept: 'application/json' },
    })
    if (direct.ok) {
      const data = (await direct.json()) as { syncedLyrics?: string }
      if (data?.syncedLyrics) return data.syncedLyrics
    }
    const loose = new URLSearchParams({
      track_name: track.title,
      artist_name: track.artist,
    })
    const search = await fetch(`https://lrclib.net/api/search?${loose}`, {
      headers: { Accept: 'application/json' },
    })
    if (search.ok) {
      const rows = (await search.json()) as { syncedLyrics?: string }[]
      const hit = Array.isArray(rows)
        ? rows.find((row) => row?.syncedLyrics)
        : undefined
      if (hit?.syncedLyrics) return hit.syncedLyrics
    }
  } catch {
    /* no lyrics anywhere — the shelf still works */
  }
  return ''
}

export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = value
    area.style.position = 'fixed'
    area.style.opacity = '0'
    area.style.top = '0'
    area.style.left = '0'
    area.style.width = '1px'
    area.style.height = '1px'
    area.style.pointerEvents = 'none'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    document.body.removeChild(area)
    return ok
  }
}