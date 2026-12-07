import { useEffect, useMemo, useState } from 'react'
import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { Track } from '../../shared/types'
import { filterById } from '../../shared/filters'
import { activeLyricIndex, parseLrc } from '../../shared/lrc'
import { music } from '../lib/audio'
import { createLaceStripCanvas, downloadCanvas } from '../lib/strip'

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
  videoRef: RefObject<HTMLVideoElement | null>
  permission: 'pending' | 'ready' | 'denied' | 'unsupported'
  ready: boolean
  /** The frames the shutter has taken so far (empty strings until shot). */
  shots: string[]
  /** The four-shot run has finished and the sleeve should develop. */
  completed: boolean
  /** Leave the case for the darkroom / filter studio. */
  onFilter: () => void
  /** Throw the strip away and shoot the four frames again. */
  onTakeAgain: () => void
}

const DEMO_PORTRAITS = [
  'https://picsum.photos/seed/sideb-case-1/600/800',
  'https://picsum.photos/seed/sideb-case-2/600/800',
  'https://picsum.photos/seed/sideb-case-3/600/800',
  'https://picsum.photos/seed/sideb-case-4/600/800',
]

/**
 * A soft warm sepia studio tone, the CD-case house look. Kept for the sleeve's
 * own print styling only — the live preview and the captured frames always use
 * whichever filter pill the booth is set to, so a pick is never overridden.
 */
export const CASE_TONE_CSS = 'sepia(40%) contrast(106%) saturate(76%) brightness(103%)'
export const CASE_TONE_CTX = 'sepia(0.4) contrast(1.06) saturate(0.76) brightness(1.03)'

/**
 * The "CD Album Case" solo booth. A cream square album sleeve sits on a ribbed
 * crimson velvet curtain with a silver CD spinning out from behind its right
 * edge. The sleeve holds the mirrored live camera, the song's progress bar and
 * clock; the synced lyric runs beneath the sleeve over the curtain. After the
 * four flashes the sleeve develops into a lace-trimmed photo strip.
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
  videoRef,
  permission,
  ready,
  shots,
  completed,
  onFilter,
  onTakeAgain,
}: Props) {
  const filterSpec = filterById(filter)
  const grainOn = showGrain && filterSpec.grain
  // Honour the booth's own filter pill — the case adds no tone of its own.
  const liveCss = filterSpec.css
  const complete = completed && shots.length === 4 && shots.every(Boolean)

  const [stage, setStage] = useState<'live' | 'developing' | 'reveal'>('live')
  const [saveOpen, setSaveOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [, setTick] = useState(0)

  // Four frames in, the sleeve develops for a beat, then the lace strip grows
  // out of it. A retake drops straight back to the live camera.
  useEffect(() => {
    if (!complete || phase !== 'ready') {
      setStage('live')
      setSaveOpen(false)
      return
    }
    setStage('developing')
    const timer = window.setTimeout(() => setStage('reveal'), 1500)
    return () => window.clearTimeout(timer)
  }, [complete, phase])

  // Real-time player clock and synced lyric.
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 200)
    return () => window.clearInterval(id)
  }, [])

  const position = music.position()
  const duration = music.duration()
  const lines = useMemo(
    () => parseLrc(track?.syncedLyrics),
    [track?.syncedLyrics],
  )
  const lineIndex = activeLyricIndex(lines, position)
  const line = lines[lineIndex]?.text ?? ''
  const nextLine = lines[lineIndex + 1]?.text ?? ''
  const poseProgress =
    active === null ? 0 : Math.min(100, ((active + 1) / 4) * 100)
  const progress =
    position > 0 && duration > 0
      ? Math.min(100, (position / duration) * 100)
      : poseProgress
  const playing = music.isPlaying && music.current?.id === track?.id

  const saveStrip = async () => {
    if (saving || !complete) return
    setSaving(true)
    try {
      const canvas = await createLaceStripCanvas(shots, {
        title: track?.title ?? '',
        artist: track?.artist ?? '',
        name,
        city,
      })
      const slug = (track?.title || city || 'strip')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      downloadCanvas(canvas, `sideb-cd-case-${slug || 'strip'}.png`)
      setSaveOpen(false)
      onNotify('Strip saved — check your downloads.')
    } catch {
      onNotify('Could not save the strip. Try that again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`cdcase ${theme} stage-${stage}`}>
      <div className="cdcase-backdrop" aria-hidden="true">
        <div className="cdcase-ribs" />
        <div className="cdcase-glow" />
        <div className="cdcase-vignette" />
      </div>

      <div className="cdcase-stage">
        <div className="cdcase-assembly">
          <div className="cdcase-disc-slot" aria-hidden="true">
            <div
              className={`cdcase-disc ${
                playing || phase === 'shooting' || stage !== 'live'
                  ? 'spinning'
                  : ''
              }`}
            >
              <span className="cdcase-holo" />
              <div className="cdcase-disc-print">
                <span className="cdcase-brand">SIDEB</span>
                <span className="cdcase-brand-sub">photobooth</span>
                <span className="cdcase-cdr">CD-R</span>
              </div>
              <div className="cdcase-disc-track">
                <span className="cdcase-disc-title">
                  {track?.title ? `“${track.title}”` : '“your soundtrack”'}
                </span>
                <span className="cdcase-disc-meta">
                  {track?.artist ? track.artist.toUpperCase() : 'SIDEB STUDIO'} ·
                  4 POSES · 2026
                </span>
              </div>
              <span className="cdcase-disc-ring" />
              <span className="cdcase-spindle" />
            </div>
          </div>

          <div className={`cdcase-sleeve ${stage === 'reveal' ? 'is-strip' : ''}`}>
            {stage === 'reveal' ? (
              <LaceStrip shots={shots} />
            ) : (
              <>
                <div className="cdcase-viewfinder">
                  <video
                    ref={videoRef}
                    className={`cdcase-video ${permission !== 'ready' || demo ? 'is-hidden' : ''}`}
                    style={{ filter: liveCss }}
                    autoPlay
                    muted
                    playsInline
                  />
                  {demo && (
                    <img
                      className="cdcase-demo"
                      src={DEMO_PORTRAITS[(active ?? 0) % DEMO_PORTRAITS.length]}
                      alt=""
                      style={{ filter: liveCss }}
                    />
                  )}
                  {permission !== 'ready' && !demo && (
                    <div className="cdcase-offline">
                      <span className="cdcase-ring-dot" />
                      <p>Camera off</p>
                      <span>Demo mode still shoots the case.</span>
                    </div>
                  )}

                  <span className="cdcase-badge">
                    <i className={`led ${demo ? 'demo' : ''}`} />
                    {demo ? 'Demo portraits' : 'Live · Front cam'}
                  </span>
                  <span className="cdcase-frame-no">
                    {String((active ?? 0) + 1).padStart(2, '0')} / 04
                  </span>

                  {phase === 'shooting' && count > 0 && (
                    <div className="cdcase-count" aria-live="polite">
                      <span>{count}</span>
                    </div>
                  )}

                  {stage === 'developing' && (
                    <div className="cdcase-developing" aria-live="polite">
                      <p>developing...</p>
                    </div>
                  )}
                </div>

                <div className="cdcase-player">
                  <span className="cdcase-player-title">
                    {track?.title ?? 'No song yet'}
                  </span>
                  <span className="cdcase-player-bar" aria-hidden="true">
                    <span style={{ width: `${progress}%` }} />
                  </span>
                  <span className="cdcase-player-time">
                    {formatClock(position)} / {formatClock(duration)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="cdcase-lyric" aria-live="polite">
          {stage === 'reveal' ? (
            <p className="cdcase-lyric-foot">
              {name || 'You'} · {city || 'Somewhere'} ·{' '}
              {track?.title ? `“${track.title}”` : 'one song, four frames'}
            </p>
          ) : (
            <>
              <p className="cdcase-lyric-now">
                {line || (phase === 'shooting' ? 'look up, smile' : 'pick a song')}
              </p>
              {nextLine && <p className="cdcase-lyric-next">{nextLine}</p>}
            </>
          )}
        </div>
      </div>

      <div className="cdcase-controls">
        {stage === 'reveal' ? (
          <div className="cdcase-actions">
            <button type="button" className="cdcase-pill" onClick={onFilter}>
              filter
            </button>
            <button
              type="button"
              className="cdcase-pill"
              onClick={() => setSaveOpen(true)}
            >
              save image
            </button>
            <button type="button" className="cdcase-pill" onClick={onTakeAgain}>
              take again
            </button>
            <button type="button" className="quiet cdcase-leave" onClick={onCancel}>
              Leave
            </button>
          </div>
        ) : (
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
              <button
                type="button"
                className="cta large"
                onClick={onShoot}
                disabled={!ready}
              >
                Start the case
              </button>
            )}
          </div>
        )}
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

      {saveOpen &&
        createPortal(
          <div
            className="cdcase-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Save this strip"
            onClick={(event) => {
              if (event.target === event.currentTarget) setSaveOpen(false)
            }}
          >
            <div className="cdcase-modal-card">
              <div className="cdcase-modal-preview">
                <LaceStrip shots={shots} small />
              </div>
              <div className="cdcase-modal-actions">
                <button
                  type="button"
                  className="cta"
                  onClick={() => void saveStrip()}
                  disabled={saving}
                >
                  {saving ? 'preparing…' : 'save this strip'}
                </button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => setSaveOpen(false)}
                >
                  close
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

function LaceStrip({
  shots,
  small,
}: {
  shots: string[]
  small?: boolean
}) {
  return (
    <div className={`cdcase-lace ${small ? 'small' : ''}`}>
      <div className="cdcase-lace-photos">
        {[0, 1, 2, 3].map((i) => (
          <div className="cdcase-lace-cell" key={i}>
            {shots[i] ? (
              <img src={shots[i]} alt={`Frame ${i + 1}`} />
            ) : (
              <span className="cdcase-lace-empty" />
            )}
            <em>{String(i + 1).padStart(2, '0')}</em>
          </div>
        ))}
      </div>
      <p className="cdcase-lace-foot">SIDEB · CD CASE · 4 POSES · 1 SONG</p>
    </div>
  )
}

function formatClock(total: number) {
  const safe = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
