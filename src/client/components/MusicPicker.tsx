import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import type { Track } from '../../shared/types'
import {
  curatedTracks,
  searchTracks,
  trendingTracks,
} from '../lib/api'
import { music } from '../lib/audio'

type Props = {
  track: Track | null
  onSelect: (track: Track) => void
}

export function MusicPicker({ track, onSelect }: Props) {
  const [handpicked, setHandpicked] = useState<Track[]>([])
  const [shelf, setShelf] = useState<Track[]>([])
  const [tab, setTab] = useState<'handpicked' | 'trending'>('handpicked')
  const [results, setResults] = useState<Track[] | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [previewing, setPreviewing] = useState<string | null>(null)
  const previewTimer = useRef<number | null>(null)

  useEffect(() => {
    let live = true
    trendingTracks()
      .then((tracks) => {
        if (!live) return
        setShelf(tracks)
      })
      .catch(() => {
        if (!live) return
        setError('The trending shelf is not answering. Check back in a moment.')
      })
    curatedTracks()
      .then((tracks) => {
        if (!live) return
        setHandpicked(tracks)
      })
      .catch(() => {
        if (!live) return
        setError('The handpicked shelf is not answering. Check back in a moment.')
      })
    setLoading(false)
    return () => {
      live = false
      if (previewTimer.current) window.clearTimeout(previewTimer.current)
    }
  }, [])

  const playPreview = (item: Track) => {
    if (previewTimer.current) window.clearTimeout(previewTimer.current)
    setPreviewing(item.id)
    void music.preview(item, 5)
    previewTimer.current = window.setTimeout(() => {
      setPreviewing((current) => (current === item.id ? null : current))
    }, 5200)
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
    try {
      const tracks = await searchTracks(term)
      setResults(tracks)
      if (!tracks.length)
        setError(`Nothing on the shelf for “${term}”. Try another spelling.`)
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
    const title = file.name.replace(/\.[^.]+$/, '').slice(0, 120) || 'Local file'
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
    setError('')
  }

  const list = results ?? (tab === 'handpicked' ? handpicked : shelf)
  const label = results
    ? `${results.length} result${results.length === 1 ? '' : 's'} for “${query.trim()}”`
    : tab === 'handpicked'
      ? 'Handpicked for the booth'
      : 'Trending now'

  return (
    <div className="music-picker">
      <form className="music-search" onSubmit={(event) => void runSearch(event)}>
        <span className="music-search-icon" aria-hidden="true">
          ⌕
        </span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a song or artist — Fujii Kaze, SZA, The Weeknd…"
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

      <div className="music-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'handpicked'}
          className={tab === 'handpicked' ? 'on' : ''}
          onClick={() => setTab('handpicked')}
        >
          Handpicked
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'trending'}
          className={tab === 'trending' ? 'on' : ''}
          onClick={() => setTab('trending')}
        >
          Trending now
        </button>
      </div>

      <div className="shelf-head">
        <span className="micro-label">{label}</span>
        <span className="shelf-actions">
          {!results && (
            <span className="shelf-hint">Tap a track to put it on the disc</span>
          )}
          {results && (
            <button
              type="button"
              className="quiet small"
              onClick={() => {
                setResults(null)
                setError('')
              }}
            >
              Back to the shelf
            </button>
          )}
          <span className="shelf-source">iTunes previews · 30s</span>
        </span>
      </div>

      {error && (
        <p className="music-note" role="status">
          {error}
        </p>
      )}

      {list.length ? (
        <ul className={`track-shelf ${results ? 'grid' : 'rail'}`}>
          {list.map((item) => {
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
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        'Preview 5s'
                      )}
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
        </ul>
      ) : (
        <p className="music-note">
          {loading ? 'Loading the shelf…' : 'No tracks here yet.'}
        </p>
      )}
    </div>
  )
}