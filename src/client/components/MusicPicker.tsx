import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import type { Track } from '../../shared/types'
import {
  artistLaneTracks,
  curatedTracks,
  lanes,
  trendingTracks,
} from '../lib/api'
import {
  searchTracksWithFallback,
  trendingTracksWithFallback,
} from '../../shared/itunes'
import { music } from '../lib/audio'

type ItunesSong = {
  kind?: string
  trackId?: number
  trackName?: string
  artistName?: string
  collectionName?: string
  artworkUrl100?: string
  previewUrl?: string
  trackTimeMillis?: number
}

const artwork600 = (url?: string) =>
  url ? url.replace(/\d+x\d+bb\.(jpg|png)$/i, '600x600bb.jpg') : ''

/** Map raw iTunes Search API results into playable Tracks. */
function itunesToTracks(results: unknown): Track[] {
  const list = Array.isArray(results) ? (results as ItunesSong[]) : []
  const seen = new Set<string>()
  const tracks: Track[] = []
  for (const song of list) {
    if (!song?.trackId || !song.trackName || !song.artistName) continue
    if (!song.previewUrl) continue
    if (song.kind && song.kind !== 'song') continue
    const id = `itunes-${song.trackId}`
    if (seen.has(id)) continue
    seen.add(id)
    tracks.push({
      id,
      title: song.trackName.slice(0, 120),
      artist: song.artistName.slice(0, 120),
      album: (song.collectionName ?? '').slice(0, 120),
      artworkUrl: artwork600(song.artworkUrl100),
      previewUrl: song.previewUrl,
      duration: Math.round((song.trackTimeMillis ?? 0) / 1000),
      syncedLyrics: '',
    })
  }
  return tracks
}

function itunesSearchUrl(term: string, limit: number) {
  const query = new URLSearchParams({
    term,
    media: 'music',
    entity: 'song',
    limit: String(limit),
  })
  return `https://itunes.apple.com/search?${query}`
}

/** JSONP fallback for browsers/regions where the iTunes fetch is CORS-blocked. */
function itunesJsonp(url: string): Promise<ItunesSong[]> {
  return new Promise((resolve) => {
    const callback = `__sidebItunes_${Date.now()}_${Math.round(
      Math.random() * 1e6,
    )}`
    const script = document.createElement('script')
    const timer = window.setTimeout(() => finish([]), 8000)
    const finish = (results: ItunesSong[]) => {
      window.clearTimeout(timer)
      try {
        delete (window as unknown as Record<string, unknown>)[callback]
      } catch {
        /* ignore */
      }
      script.remove()
      resolve(results)
    }
    ;(window as unknown as Record<string, unknown>)[callback] = (
      data: { results?: ItunesSong[] },
    ) => finish(data?.results ?? [])
    script.onerror = () => finish([])
    script.src = `${url}&callback=${callback}`
    document.head.appendChild(script)
  })
}

/** Direct browser → iTunes fetch, with a JSONP fallback. Zero server needed. */
async function fetchItunesTracks(term: string, limit = 30): Promise<Track[]> {
  const url = itunesSearchUrl(term, limit)
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (response.ok) {
      const data = (await response.json()) as { results?: ItunesSong[] }
      const tracks = itunesToTracks(data?.results).slice(0, limit)
      if (tracks.length) return tracks
    }
  } catch {
    /* blocked by CORS — fall through to JSONP */
  }
  try {
    return itunesToTracks(await itunesJsonp(url)).slice(0, limit)
  } catch {
    return []
  }
}

type Props = {
  track: Track | null
  onSelect: (track: Track) => void
}

type Lane = 'all' | 'pop' | 'afrobeats' | 'hip-hop' | 'kpop' | 'latin' | 'indie' | 'vintage'
type ShelfMode = 'grid' | 'list'

const LANE_LABEL: Record<string, string> = {
  pop: 'Pop',
  afrobeats: 'Afrobeats',
  'hip-hop': 'Hip-hop',
  kpop: 'K-pop',
  latin: 'Latin',
  indie: 'Indie',
  vintage: 'Vintage',
}

const LANES: Lane[] = [
  'all',
  'pop',
  'afrobeats',
  'hip-hop',
  'kpop',
  'latin',
  'indie',
  'vintage',
]

export function MusicPicker({ track, onSelect }: Props) {
  const [handpicked, setHandpicked] = useState<Track[]>([])
  const [trending, setTrending] = useState<Track[]>([])
  const [laneTracksMap, setLaneTracksMap] = useState<Record<string, Track[]>>({})
  const [laneArtistsMap, setLaneArtistsMap] = useState<Record<string, string[]>>({})
  const [tab, setTab] = useState<Lane>('all')
  const [source, setSource] = useState<'handpicked' | 'trending'>('handpicked')
  const [results, setResults] = useState<Track[] | null>(null)
  const [query, setQuery] = useState('')
  const [artist, setArtist] = useState<string | null>(null)
  const [shelf, setShelf] = useState<Track[]>([])
  const [mode, setMode] = useState<ShelfMode>('grid')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(6)
  const previewTimer = useRef<number | null>(null)

  useEffect(() => {
    let live = true
    const fail = (message: string) => {
      if (live) setError(message)
    }
    let pending = 3
    const settle = () => {
      pending -= 1
      if (pending <= 0 && live) setLoading(false)
    }
    setLoading(true)
    curatedTracks()
      .then((tracks) => live && setHandpicked(tracks))
      .catch(() => live && fail('The handpicked shelf is not answering.'))
      .finally(() => live && settle())
    trendingTracks()
      .then((tracks) => live && setTrending(tracks))
      .catch(() => live && fail('The trending shelf is not answering.'))
      .finally(() => live && settle())
    lanes()
      .then((data) => {
        if (!live) return
        setLaneArtistsMap(
          Object.fromEntries(Object.entries(data.lanes).map(([id, info]) => [id, info.artists])),
        )
        setLaneTracksMap(
          Object.fromEntries(Object.entries(data.tracks).map(([id, tracks]) => [id, tracks])),
        )
      })
      .catch(() => live && fail('The artist lanes are not loading.'))
      .finally(() => live && settle())
    return () => {
      live = false
      if (previewTimer.current) window.clearTimeout(previewTimer.current)
    }
  }, [])

  // Primary trending layer: fetch straight from iTunes on first render, so the
  // Trending tab fills on Vercel even when /api/music/* is unavailable. This
  // only feeds the Trending tab; it never turns the shelf into search mode.
  useEffect(() => {
    let live = true
    fetchItunesTracks('top hits', 30)
      .then(async (tracks) => {
        if (!live) return
        if (tracks.length) {
          setTrending(tracks)
          return
        }
        // Last resort: the bundled trending catalog (no network at all).
        const bundled = await trendingTracksWithFallback(30)
        if (live && bundled.length) setTrending(bundled)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    // Reset visibleCount to 6 whenever search query changes
    if (query.trim().length >= 2 && results) {
      // Keep current visibleCount, just ensure it doesn't exceed results length
      setVisibleCount((prev) => Math.min(prev, results.length))
    } else if (query.trim().length < 2) {
      // Reset when search is cleared
      setVisibleCount(6)
    }
  }, [query, results])

  const playPreview = (item: Track) => {
    if (previewTimer.current) window.clearTimeout(previewTimer.current)
    setPreviewing(item.id)
    void music.preview(item, 5)
    previewTimer.current = window.setTimeout(() => {
      setPreviewing((current) => (current === item.id ? null : current))
    }, 5200)
  }

  const clearSearch = () => {
    setResults(null)
    setArtist(null)
    setShelf([])
    setQuery('')
    setError('')
    setVisibleCount(6)
  }

  const runSearch = async (event: FormEvent) => {
    event.preventDefault()
    const term = query.trim()
    if (term.length < 2) {
      setError('Type at least two letters of a song or artist.')
      return
    }
    setLoading(true)
    setError('')
    setArtist(null)
    try {
      // Primary: fetch straight from iTunes in the browser (no server needed).
      // Backup: the bundled fallback catalog keeps the shelf alive offline.
      let tracks = await fetchItunesTracks(term, 30)
      if (!tracks.length) tracks = await searchTracksWithFallback(term, 30)
      setResults(tracks)
      setVisibleCount(6) // Reset to first 6 on new search
      if (!tracks.length)
        setError(`Nothing on the shelf for “${term}”. Try another spelling.`)
    } catch {
      setError('The music shelf is not answering. Try again in a moment.')
    } finally {
      setLoading(false)
    }
  }

  const openArtist = async (name: string) => {
    setLoading(true)
    setError('')
    setArtist(name)
    setQuery(name)
    setResults(null)
    setVisibleCount(6) // Reset to first 6 when opening artist
    try {
      setShelf(await artistLaneTracks(name))
    } catch {
      setError('The music shelf is not answering. Try again in a moment.')
    } finally {
      setLoading(false)
    }
  }

  const useLocalFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const title = file.name.replace(/\\.[^.]+$/, '').slice(0, 120) || 'Local file'
    onSelect({
      id: `local-${Date.now()}`,
      title,
      artist: 'Local upload',
      album: 'Your own pressing',
      artworkUrl: '',
      previewUrl: URL.createObjectURL(file),
      duration: 30,
      syncedLyrics: '',
    })
    setResults(null)
    setArtist(null)
    setError('')
  }

  const isSearching = Boolean(results) || Boolean(artist)
  const allTracks = source === 'trending' ? trending : handpicked
  const laneList = (id: Lane) =>
    id === 'all' ? allTracks : laneTracksMap[id] ?? []
  const list = results ?? shelf
  const visibleList = isSearching ? list : laneList(tab)

  // Slice the visible list to the current visible count
  const displayedList = visibleList.slice(0, visibleCount)

  const label = results
    ? `${results.length} result${results.length === 1 ? '' : 's'} for “${query.trim()}”`
    : artist
      ? `${artist} · ${shelf.length} on the side B`
      : tab === 'all'
        ? 'Handpicked for the booth'
        : `${LANE_LABEL[tab] ?? tab} lane`
  const sourceLabel = results
    ? 'iTunes search'
    : artist
      ? `Line-up: ${artist}`
      : tab === 'all'
        ? source === 'trending'
          ? 'Trending now'
          : `${visibleList.length} handpicked`
        : 'Your most-used in this lane'

  const lanesFor = (id: Lane) =>
    id === 'all' ? allTracks : laneTracksMap[id] ?? []
  const artistsFor = (id: Lane) => (id === 'all' ? [] : laneArtistsMap[id] ?? [])

  return (
    <div className="music-picker">
      <form className="music-search" onSubmit={(event) => void runSearch(event)}>
        <span className="music-search-icon" aria-hidden="true">⌕</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a song or artist — Don Toliver, Asake, BTS, Bad Bunny…"
          maxLength={80}
          aria-label="Search for a song"
        />
        <button type="submit" className="cta small" disabled={loading}>
          {loading ? 'Searching…' : 'Search'}
        </button>
        <label className="upload-btn">
          Upload MP3
          <input type="file" accept="audio/*,.mp3,.m4a,.wav" onChange={useLocalFile} />
        </label>
      </form>

      <div className="music-tabs" role="tablist" aria-label="Music shelf">
        <button
          type="button"
          role="tab"
          aria-selected={!isSearching && source === 'handpicked' && tab === 'all'}
          className={
            !isSearching && source === 'handpicked' && tab === 'all' ? 'on' : ''
          }
          onClick={() => {
            setSource('handpicked')
            setArtist(null)
            setResults(null)
            setShelf([])
            setQuery('')
            setTab('all')
            setVisibleCount(6)
            setError('')
          }}
        >
          Handpicked
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isSearching && source === 'trending' && tab === 'all'}
          className={
            !isSearching && source === 'trending' && tab === 'all' ? 'on' : ''
          }
          onClick={() => {
            setSource('trending')
            setArtist(null)
            setResults(null)
            setShelf([])
            setQuery('')
            setTab('all')
            setVisibleCount(6)
            setError('')
          }}
        >
          Trending now
        </button>
        <span className="music-tab-note">
          {artist ? 'artist line-up' : 'search, or pick a lane below'}
        </span>
      </div>

      <div className="shelf-head">
        <span className="micro-label">{label}</span>
        <span className="shelf-actions">
          {!isSearching && (
            <>
            <span className="shelf-hint">Tap a track to put it on the disc</span>
            <span className="shelf-count" aria-live="polite">{visibleList.length}</span>
            </>
          )}{' '}
          {isSearching && (
            <button type="button" className="quiet small" onClick={clearSearch}>
              Back to the shelf
            </button>
          )}
          <span className="shelf-source">{sourceLabel}</span>
        </span>
      </div>

      {error && (
        <p className="music-note" role="status">{error}</p>
      )}

      {!isSearching && tab !== 'all' && (
        <div className="shelf-filter-row">
          <div className="shelf-tabs" role="tablist" aria-label="Browse by lane">
            {LANES.filter((id) => id !== 'all').map((id) => (
              <button
                type="button"
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'on' : ''}
                onClick={() => {
                  setTab(id)
                  setVisibleCount(6)
                }}
              >
                {LANE_LABEL[id]}
              </button>
            ))}
          </div>
          <div className="shelf-list-toggle" role="group" aria-label="List or grid">
            <button
              type="button"
              className={mode === 'grid' ? 'on' : ''}
              aria-pressed={mode === 'grid'}
              onClick={() => setMode('grid')}
            >
              Grid
            </button>
            <button
              type="button"
              className={mode === 'list' ? 'on' : ''}
              aria-pressed={mode === 'list'}
              onClick={() => setMode('list')}
            >
              List
            </button>
          </div>
        </div>
      )}

      {!isSearching && tab === 'all' && (
        <div className="shelf-filter-row">
          <div className="shelf-lane-row">
            <span className="shelf-lane-label">Lanes</span>
            {LANES.filter((laneId) => laneId !== 'all').map((laneId) => {
              const isActive = Object.is(tab, laneId)
              return (
                <button
                  type="button"
                  key={laneId}
                  role="tab"
                  aria-selected={isActive}
                  className={isActive ? 'on' : ''}
                  onClick={() => {
                    setTab(laneId)
                    setVisibleCount(6)
                  }}
                >
                  {LANE_LABEL[laneId]}
                </button>
              )
            })}
          </div>
          <div className="shelf-list-toggle" role="group" aria-label="List or grid">
            <button
              type="button"
              className={mode === 'grid' ? 'on' : ''}
              aria-pressed={mode === 'grid'}
              onClick={() => setMode('grid')}
            >
              Grid
            </button>
            <button
              type="button"
              className={mode === 'list' ? 'on' : ''}
              aria-pressed={mode === 'list'}
              onClick={() => setMode('list')}
            >
              List
            </button>
          </div>
          <span className="shelf-lane-hint">
            Pick a lane to group the same songs by how they are used.
          </span>
        </div>
      )}

      {!isSearching && tab !== 'all' && (
        <section className="shelf-group-row" aria-label="Artists in this lane">
          <div className="shelf-group-head">
            <span className="micro-label">
              Artists in the {LANE_LABEL[tab]} lane
            </span>
            <span className="shelf-group-copy">
              Pick a name to see their line-up.
            </span>
          </div>
          <div className="shelf-groups-grid">
            {artistsFor(tab).map((name) => (
              <button
                type="button"
                className="shelf-group"
                key={name}
                onClick={() => void openArtist(name)}
              >
                <span className="shelf-group-name">{name}</span>
                <span className="shelf-group-count">
                  {lanesFor(tab).filter((item) => item.artist === name).length} on the shelf
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {visibleList.length ? (
        <ul className={`track-shelf ${mode === 'list' ? 'list' : 'grid'}`}>
          {displayedList.map((item) => {
            const selected = track?.id === item.id
            return (
              <li key={item.id}>
                <article className={`track-card ${selected ? 'selected' : ''}`}>
                  <span className="track-art">
                    {item.artworkUrl ? (
                      <img src={item.artworkUrl} alt="" loading="lazy" />
                    ) : (
                      <span className="track-art-fallback" aria-hidden="true">
                        ♪
                      </span>
                    )}
                    {selected && <span className="track-art-badge">ON THE DISC</span>}
                  </span>
                  <div className="track-info">
                    <p className="track-card-title" title={item.title}>
                      {item.title}
                    </p>
                    <p className="track-card-artist" title={item.artist}>
                      {item.artist}
                    </p>
                    <p className="track-card-album">{item.album || 'Single'}</p>
                  </div>
                  <div className="track-card-actions">
                    <button
                      type="button"
                      className={`preview-btn ${previewing === item.id ? 'on' : ''}`}
                      onClick={() => playPreview(item)}
                      aria-label={`Preview 5 seconds of ${item.title}`}
                    >
                      {previewing === item.id ? (
                        <span className="eq" aria-hidden="true">
                          <i /> <i /> <i />
                        </span>
                      ) : ('Preview 5s')}
                    </button>
                    <button
                      type="button"
                      className={`select-btn ${selected ? 'on' : ''}`}
                      onClick={() => onSelect(item)}
                      aria-pressed={selected}
                    >
                      {selected ? 'Selected ✓' : 'Select track'}
                    </button>
                  </div>
                </article>
              </li>
            )
          })}
          {/* "More" button section */}
          {visibleList.length > 6 && (
            <li className="track-shelf-more" style={{ textAlign: 'center', marginTop: '8px' }}>
              <button
                type="button"
                className="cta small"
                onClick={() => {
                  if (visibleCount >= visibleList.length) {
                    setVisibleCount(6)
                  } else {
                    setVisibleCount((prev) => Math.min(prev + 6, visibleList.length))
                  }
                }}
                style={{
                  transition: 'opacity 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
                  opacity: 1,
                }}
              >
                {visibleCount >= visibleList.length ? 'Show Less' : 'More +'}
              </button>
            </li>
          )}
        </ul>
      ) : (
        <p className="music-note">
          {loading ? 'Loading the shelf…' : 'No tracks here yet. Try another search.'}
        </p>
      )}

      {!isSearching && !loading && tab === 'all' && (
        <p className="shelf-footnote">
          {source === 'trending'
            ? 'Trending now: what your booth has used most.'
            : `${visibleList.length} handpicked songs, every one a real track with a 30-second preview.`}
        </p>
      )}
    </div>
  )
}