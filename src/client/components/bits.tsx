import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { ThemeId, Track } from '../../shared/types'
import { activeLyricIndex, parseLrc } from '../../shared/lrc'
import { music } from '../lib/audio'
import { demoPoses } from '../lib/demo'
import { createStripCanvas, type StripInput } from '../lib/strip'
import { WHATSAPP_SAFE_LENGTH } from '../lib/coop'

export function SoundToggle() {
  const [state, setState] = useState({ muted: music.isMuted, playing: music.isPlaying })
  useEffect(() => {
    const id = window.setInterval(
      () => setState({ muted: music.isMuted, playing: music.isPlaying }),
      350,
    )
    return () => window.clearInterval(id)
  }, [])
  return (
    <button
      type="button"
      className={`sound-toggle ${state.playing && !state.muted ? 'live' : ''}`}
      aria-pressed={!state.muted}
      onClick={() => setState((current) => ({ ...current, muted: music.toggleMute() }))}
    >
      <span className="sound-bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {state.muted ? 'Muted' : state.playing ? 'Sound on' : 'Sound off'}
    </button>
  )
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function Lyrics({
  track,
  compact,
}: {
  track: Track | null
  compact?: boolean
}) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 140)
    return () => window.clearInterval(id)
  }, [track?.id])

  const position = music.position()
  const playing = music.isPlaying && music.current?.id === track?.id
  const lines = useMemo(() => parseLrc(track?.syncedLyrics), [track?.syncedLyrics])
  const index = activeLyricIndex(lines, position)
  const current = lines[index]
  const next = lines[index + 1]
  const duration = music.duration()

  return (
    <aside className={`lyrics ${compact ? 'compact' : ''} ${track ? '' : 'empty'}`}>
      <header className="lyrics-head">
        <span className="live-dot" />
        <span>{track ? `Now playing · ${track.album || 'Single'}` : 'Now playing · nothing yet'}</span>
        <span className="lyrics-time">{formatTime(position)}</span>
      </header>
      <h3 className="lyrics-title">{track?.title ?? 'Pick a track'}</h3>
      <p className="lyrics-artist">
        {track ? track.artist : 'Trending, search, or upload your own'}
      </p>

      {lines.length ? (
        <div className="lyrics-live" aria-live="polite">
          <p className="lyric-now">{current?.text ?? '♪'}</p>
          <p className="lyric-next">{next?.text ?? ''}</p>
        </div>
      ) : (
        <>
          <div
            className={`visualizer ${playing ? 'on' : ''}`}
            role="img"
            aria-label={track ? 'Audio visualizer' : 'No track selected'}
          >
            {Array.from({ length: 15 }, (_, i) => (
              <i key={i} style={{ animationDelay: `${i * 80}ms` }} />
            ))}
          </div>
          <p className="visualizer-note">
            {track
              ? track.syncedLyrics
                ? 'Lyrics are between the lines'
                : 'No synced lyrics · album credit shown'
              : 'Pick a song to bring the booth to life'}
          </p>
        </>
      )}

      <div className="lyrics-progress" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (position / duration) * 100)}%` }} />
      </div>
      <p className="lyrics-mood">
        {lines.length ? 'Synced with LRCLIB' : track ? 'Streaming a 30-second preview' : 'iTunes previews · 30 seconds'}
      </p>
    </aside>
  )
}

export function Vinyl({ track }: { track: Track | null }) {
  const style = { '--track-accent': '#d9b06a' } as CSSProperties
  return (
    <div className="cd" style={style} aria-hidden="true">
      <div className={`cd-disc ${track?.artworkUrl ? 'has-art' : ''}`}>
        {track?.artworkUrl ? (
          <img className="cd-art" src={track.artworkUrl} alt="" crossOrigin="anonymous" />
        ) : (
          <div className="cd-label">
            <span className="cd-side">SIDE B</span>
            <span className="cd-title">{track?.title ?? 'Your soundtrack'}</span>
            <span className="cd-artist">{track?.artist ?? 'SIDEB PRESSINGS'}</span>
            <span className="cd-cat">SB–001</span>
          </div>
        )}
        <span className="cd-gloss" />
        <span className="cd-hole" />
      </div>
      <p className="cd-caption">
        {track ? `${track.artist.toUpperCase()} · 30 SEC` : 'PICK A TRACK · 33⅓ RPM'}
      </p>
    </div>
  )
}

export function StripCanvas({
  input,
  className,
  width,
}: {
  input: StripInput
  className?: string
  width?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const key = useMemo(() => {
    let hash = 0
    const source = input.poses.join('|')
    for (let i = 0; i < source.length; i++)
      hash = (hash * 31 + source.charCodeAt(i)) | 0
    return JSON.stringify([
      input.mode,
      input.layout,
      input.filter,
      input.frame,
      input.showDate,
      input.showCities,
      input.cityA,
      input.cityB,
      input.nameA,
      input.nameB,
      input.track?.artworkUrl,
      input.track?.title,
      input.lyric,
      input.poses.length,
      source.length,
      hash,
    ])
  }, [input])
  useEffect(() => {
    let live = true
    setReady(false)
    createStripCanvas(input)
      .then((source) => {
        if (!live || !ref.current) return
        const target = ref.current
        target.width = source.width
        target.height = source.height
        target.getContext('2d')!.drawImage(source, 0, 0)
        setReady(true)
      })
      .catch(() => setReady(false))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return (
    <canvas
      ref={ref}
      className={`${className ?? ''} ${ready ? 'is-ready' : ''}`}
      style={width ? { width } : undefined}
      aria-label="Your photo strip"
      role="img"
    />
  )
}

export function DemoStrip({
  frameClass = 'black',
  poses,
}: {
  frameClass?: string
  poses?: string[]
}) {
  const images = useMemo(() => poses ?? demoPoses(1, 'a'), [poses])
  return (
    <div className={`demo-strip ${frameClass}`}>
      <div className="demo-strip-head">
        <span>SIDEB</span>
        <span>4 POSES · 1 SONG</span>
      </div>
      <div className="demo-strip-photos">
        {images.map((src, i) => (
          <img key={i} src={src} alt="" />
        ))}
      </div>
      <div className="demo-strip-foot">
        <span>Johannesburg — Seoul</span>
        <span>26 12 05</span>
      </div>
    </div>
  )
}

export function Toast({
  message,
  tone = 'ink',
}: {
  message: string
  tone?: 'ink' | 'warm'
}) {
  return (
    <div className={`toast ${tone}`} role="status">
      <span className="toast-mark">✦</span>
      {message}
    </div>
  )
}

export function ThemeTag({ theme }: { theme: ThemeId }) {
  return (
    <span className="theme-tag">
      {theme === 'editorial' ? 'Editorial Minimal' : 'Velvet CD Studio'}
    </span>
  )
}

export function ShareLink({
  url,
  onCopy,
  copied,
}: {
  url: string
  onCopy: () => void
  copied: boolean
}) {
  const tooLong = url.length > WHATSAPP_SAFE_LENGTH
  return (
    <div className="share-link">
      <span className="share-label">Your co-op link</span>
      <div className="share-row">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="cta small" onClick={onCopy}>
          {copied ? 'Link Copied! ✓' : 'Copy Link'}
        </button>
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        {tooLong ? (
          <button type="button" className="cta small outline" onClick={onCopy}>
            Copy for WhatsApp
          </button>
        ) : (
          <a
            className="cta small outline"
            style={{ textDecoration: 'none' }}
            href={`https://wa.me/?text=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Share via WhatsApp
          </a>
        )}
        <button type="button" className="quiet small" onClick={onCopy}>
          {copied ? 'Link Copied!' : 'Copy Link'}
        </button>
      </div>
      {tooLong && (
        <p className="share-note">
          This link carries all four frames, so it is {Math.round(url.length / 1024)} KB —
          some apps shorten very long messages. Copy the link and paste it
          directly for the full strip.
        </p>
      )}
      <p className="share-note">
        Send it to your person. They shoot the right-hand four frames from their
        own room — no account, no app.
      </p>
    </div>
  )
}
