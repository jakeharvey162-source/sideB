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

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, init)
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
    const { tracks } = await request<{ tracks: Track[] }>('/api/music/trending')
    return tracks ?? []
  } catch {
    return []
  }
}

export async function curatedTracks(): Promise<Track[]> {
  try {
    const { tracks } = await request<{ tracks: Track[] }>('/api/music/playlist')
    return tracks ?? []
  } catch {
    return []
  }
}

export async function searchTracks(term: string): Promise<Track[]> {
  const query = new URLSearchParams({ q: term })
  const { tracks } = await request<{ tracks: Track[] }>(
    `/api/music/search?${query}`,
  )
  return tracks ?? []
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
    return body.syncedLyrics ?? ''
  } catch {
    return ''
  }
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
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  }
}
