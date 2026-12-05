import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../shared/types'
import { filterById } from '../../shared/filters'

type Props = {
  track: Track | null
  filter: string
  showGrain: boolean
  active: number | null
  count: number
  phase: 'ready' | 'shooting'
  onShoot: () => void
  onStop: () => void
  onCancel: () => void
  onNotify: (message: string) => void
  name: string
  city: string
  theme: 'velvet' | 'editorial'
  demo: boolean
  onToggleDemo: () => void
}

const DEMO_PORTRAITS = [
  'https://picsum.photos/seed/sideb-case-1/600/800',
  'https://picsum.photos/seed/sideb-case-2/600/800',
  'https://picsum.photos/seed/sideb-case-3/600/800',
  'https://picsum.photos/seed/sideb-case-4/600/800',
]

/**
 * The "CD Album Case" solo viewfinder. A square album-cover frame with a live
 * music progress bar, an elapsed clock and the current lyric line underneath;
 * a large CD spins out from behind the right edge, printed with the song art,
 * the title and the SideB label. Set against crimson ribbed velvet or clean
 * editorial cream.
 *
 * The host drives the countdown and the shutter; this component only renders
 * the case and keeps the live camera in the square. Every captured frame is
 * baked with the active filter in the shared engine.
 */
export function CdAlbumCase({
  track,
  filter,
  showGrain,
  active,
  count,
  phase,
  onShoot,
  onStop,
  onCancel,
  onNotify,
  name,
  city,
  theme,
  demo,
  onToggleDemo,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [permission, setPermission] = useState<'pending' | 'ready' | 'denied'>(
    'pending',
  )
  const filterSpec = filterById(filter)
  const grainOn = showGrain && filterSpec.grain

  useEffect(() => {
    if (demo) {
      setPermission('ready')
      return
    }
    let live = true
    const open = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setPermission('denied')
          return
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        })
        if (!live) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => undefined)
        }
        setPermission('ready')
      } catch {
        setPermission('denied')
      }
    }
    void open()
    return () => {
      live = false
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [demo])

  // Live lyric line: the LRC line nearest the current frame's position.
  const [line, setLine] = useState('')
  useEffect(() => {
    if (!track?.syncedLyrics) {
      setLine('')
      return
    }
    const timed = track.syncedLyrics
      .split('\n')
      .map((raw) => {
        const m = raw.match(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\](.*)/)
        if (!m) return null
        const min = Number(m[1])
        const sec = Number(m[2])
        const ms = m[3] ? Number(m[3].padEnd(3, '0')) : 0
        return { at: min * 60 + sec + ms / 1000, text: m[4].trim() }
      })
      .filter((entry): entry is { at: number; text: string } => entry !== null)
      .sort((a, b) => a.at - b.at)
    if (!timed.length) {
      setLine('')
      return
    }
    // Each of the four frames lands a quarter of the track in.
    const perFrame = (track.duration || 180) / 4
    const target = (active ?? 0) * perFrame
    let chosen = timed[0].text
    for (const entry of timed) {
      if (entry.at <= target + 4) chosen = entry.text
      else break
    }
    setLine(chosen)
  }, [track, active])

  // Live music progress: 4 poses spread across the song.
  const progress = active === null ? 0 : ((active + 1) / 4) * 100
  const elapsed = phase === 'shooting' ? (active ?? 0) : 0

  return (
    <div className={`cdcase ${theme}`}>
      <div className="cdcase-backdrop" aria-hidden="true">
        <div className="cdcase-ribs" />
        <div className="cdcase-glow" />
      </div>

      <div className="cdcase-stage">
        <div className="cdcase-viewfinder">
          <div className="cdcase-photo">
            <video
              ref={videoRef}
              className={`cdcase-video ${permission !== 'ready' || demo ? 'is-hidden' : ''}`}
              style={{ filter: filterSpec.css }}
              autoPlay
              muted
              playsInline
            />
            {demo && (
              <img
                className="cdcase-demo"
                src={DEMO_PORTRAITS[(active ?? 0) % DEMO_PORTRAITS.length]}
                alt=""
                style={{ filter: filterSpec.css }}
              />
            )}
            {permission !== 'ready' && !demo && (
              <div className="cdcase-offline">
                <span className="cdcase-ring" />
                <p>Camera off</p>
                <span>Demo mode still shoots the case.</span>
              </div>
            )}
            <span className="cdcase-badge">
              <i className={`led ${demo ? 'demo' : ''}`} />
              {demo ? 'Demo portraits' : 'Live · front cam'}
            </span>
            <span className="cdcase-corner tl" />
            <span className="cdcase-corner tr" />
            <span className="cdcase-corner bl" />
            <span className="cdcase-corner br" />
          </div>

          <div className="cdcase-hud">
            <div className="cdcase-progress" aria-hidden="true">
              <span className="cdcase-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="cdcase-hud-row">
              <span className="cdcase-time">{formatClock(elapsed)}</span>
              <span className="cdcase-pos">
                {String((active ?? 0) + 1).padStart(2, '0')} / 04
              </span>
            </div>
          </div>

          <div className="cdcase-lyric" aria-live="polite">
            <p>
              {line ||
                (phase === 'shooting'
                  ? count > 0
                    ? `${count}…`
                    : 'Smile!'
                  : 'Pick a song to see the lyric line.')}
            </p>
          </div>
        </div>

        <div className="cdcase-disc-wrap" aria-hidden="true">
          <div className="cdcase-disc">
            {track?.artworkUrl ? (
              <img className="cdcase-disc-art" src={track.artworkUrl} alt="" />
            ) : (
              <div className="cdcase-disc-art cdcase-disc-art-empty" />
            )}
            <div className="cdcase-disc-hub" />
            <div className="cdcase-disc-shine" />
          </div>
          <div className="cdcase-disc-label">
            <span className="cdcase-disc-title">{track?.title ?? 'No track'}</span>
            <span className="cdcase-disc-artist">{track?.artist ?? 'SIDEB'}</span>
            <span className="cdcase-disc-side">SideB — the prima tapes</span>
          </div>
        </div>
      </div>

      <div className="cdcase-controls">
        <div className="cdcase-actions">
          <button type="button" className="quiet" onClick={onCancel}>
            Leave
          </button>
          <button type="button" className="pill" onClick={onToggleDemo}>
            {demo ? 'Use my camera' : 'Demo portraits'}
          </button>
          {phase === 'shooting' ? (
            <button type="button" className="cta outline" onClick={onStop}>
              Stop
            </button>
          ) : (
            <button type="button" className="cta large" onClick={onShoot}>
              Start the case
            </button>
          )}
        </div>
        <div className="cdcase-foot">
          <span className="micro-label">
            {name || 'You'} · {city || 'Somewhere'}
          </span>
          <span className="micro-label">
            {filterSpec.label}
            {grainOn ? ' · grain' : ''}
          </span>
        </div>
      </div>
    </div>
  )
}

function formatClock(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}