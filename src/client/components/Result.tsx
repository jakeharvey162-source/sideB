import { useState } from 'react'
import { stripInput, type Draft } from '../lib/draft'
import {
  createCoverCanvas,
  createStripCanvas,
  createWallpaperCanvas,
  downloadCanvas,
  stripFilename,
} from '../lib/strip'
import { ShareLink, StripCanvas } from './bits'

type Props = {
  draft: Draft
  role: 'host' | 'guest'
  posesA: string[]
  posesB: string[]
  link: string
  copied: boolean
  onCopyLink: () => void
  onRestart: () => void
  notify: (message: string) => void
}

export function Result({
  draft,
  role,
  posesA,
  posesB,
  link,
  copied,
  onCopyLink,
  onRestart,
  notify,
}: Props) {
  const combined = draft.mode === 'coop' ? [...posesA, ...posesB] : posesA
  const input = stripInput(draft, combined)
  const track = draft.track
  const [busy, setBusy] = useState<'strip' | 'wallpaper' | 'cover' | null>(null)
  const [heroIndex, setHeroIndex] = useState(0)
  const solo = draft.mode === 'solo'
  const own = role === 'guest' ? posesB : posesA
  const coverHero = own[heroIndex] ?? own[0] ?? ''

  const downloadStrip = async () => {
    if (busy) return
    setBusy('strip')
    try {
      const canvas = await createStripCanvas(input, 1.7)
      downloadCanvas(canvas, stripFilename(input))
      notify('Strip saved as a PNG.')
    } catch {
      notify('The strip did not render. Try the download again.')
    } finally {
      setBusy(null)
    }
  }

  const downloadWallpaper = async () => {
    if (busy) return
    setBusy('wallpaper')
    try {
      const canvas = await createWallpaperCanvas(input, 1)
      downloadCanvas(canvas, stripFilename(input).replace('.png', '-wallpaper.png'))
      notify('Phone wallpaper saved at 1080 × 1920.')
    } catch {
      notify('The wallpaper did not render. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const downloadCover = async () => {
    if (busy || !coverHero) return
    setBusy('cover')
    try {
      const canvas = await createCoverCanvas(input, coverHero, 1)
      downloadCanvas(canvas, stripFilename(input).replace('.png', '-cover.png'))
      notify('Album cover saved at 1080 × 1080.')
    } catch {
      notify('The cover did not render. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="screen result">
      <header className="result-header">
        <div className="topbar">
          <span className="brand">SIDEB</span>
          <span className="topbar-meta">
            {draft.mode === 'coop' ? '2 Cities Co-op' : 'Solo Booth'} ·{' '}
            {draft.theme === 'editorial' ? 'Editorial Minimal' : 'Velvet CD Studio'}
          </span>
          <button type="button" className="quiet small" onClick={onRestart}>
            Start a new booth
          </button>
        </div>
      </header>

      <section className="result-hero">
        <p className="eyebrow">
          <span className="live-dot" /> The strip is out
        </p>
        <h1 className="display">
          Take it <em>with you</em>.
        </h1>
        <p className="result-sub">
          {draft.mode === 'coop'
            ? `${draft.cityA || 'Somewhere'} and ${draft.cityB || 'Elsewhere'}, developed onto one 2×4 strip.`
            : draft.layout === 'album'
              ? 'Four frames, one song, pressed into a collector strip with its album cover.'
              : 'Four frames, one song, developed onto a single strip.'}{' '}
          Download the print, or set it as your lock screen.
        </p>
      </section>

      <div className="dispenser">
        <div className="machine">
          <div className="machine-top">
            <span className="machine-brand">SIDEB</span>
            <span className="machine-sub">Photobooth · model 04</span>
            <span className="machine-led" aria-hidden="true" />
          </div>
          <div className="machine-face">
            <div className="machine-slot" aria-hidden="true">
              <span className="slot-lip" />
              <span className="slot-dark" />
            </div>
            <div className="dispense-clip">
              <div className="dispense-strip">
                <StripCanvas input={input} className="dispense-canvas" />
              </div>
            </div>
            <div className="machine-vents" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </div>
            <button
              type="button"
              className="machine-btn"
              tabIndex={-1}
              aria-hidden="true"
            >
              ◉
            </button>
          </div>
        </div>
        <p className="dispenser-caption">
          <span className="blink" /> Developing · printed on 260gsm paper
        </p>
      </div>

      <div className="result-actions">
        <button
          type="button"
          className="cta large"
          onClick={() => void downloadStrip()}
          disabled={busy !== null}
        >
          {busy === 'strip' ? 'Rendering…' : 'Save This Strip'}
        </button>
        {solo ? (
          <button
            type="button"
            className="cta large outline"
            onClick={() => void downloadCover()}
            disabled={busy !== null}
          >
            {busy === 'cover' ? 'Rendering…' : 'Save Album Cover (1080×1080)'}
          </button>
        ) : (
          <button
            type="button"
            className="cta large outline"
            onClick={() => void downloadWallpaper()}
            disabled={busy !== null}
          >
            {busy === 'wallpaper' ? 'Rendering…' : 'Save Phone Wallpaper'}
          </button>
        )}

        {solo && own.length > 0 && (
          <div className="hero-pick">
            <span className="micro-label">Hero pose for the cover</span>
            <div className="hero-thumbs">
              {own.map((pose, i) => (
                <button
                  key={i}
                  type="button"
                  className={`hero-thumb ${heroIndex === i ? 'on' : ''}`}
                  onClick={() => setHeroIndex(i)}
                  aria-pressed={heroIndex === i}
                >
                  <img src={pose} alt={`Hero ${i + 1}`} />
                  <span>{i + 1}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {link && (
          <button type="button" className="quiet" onClick={onCopyLink}>
            {copied ? 'Link copied ✓' : 'Copy booth link'}
          </button>
        )}
      </div>

      <div className="result-meta">
        {track && (
          <>
            <span>{track.title}</span>
            <span className="dot" />
            <span>{track.artist}</span>
            <span className="dot" />
          </>
        )}
        <span>
          {draft.nameA || draft.cityA || 'You'}
          {draft.mode === 'coop' && ` · ${draft.nameB || draft.cityB || 'them'}`}
        </span>
        <span className="dot" />
        <span>
          {draft.mode === 'coop' ? '4 poses each' : '4 poses'} · 1 song
        </span>
        {role === 'guest' && <span className="badge-soft">Right half by you</span>}
      </div>
    </div>
  )
}

export function Sent({
  draft,
  posesA,
  link,
  copied,
  onCopyLink,
  onRestart,
  notify,
}: {
  draft: Draft
  posesA: string[]
  link: string
  copied: boolean
  onCopyLink: () => void
  onRestart: () => void
  notify: (message: string) => void
}) {
  const input = stripInput(draft, posesA)
  const [busy, setBusy] = useState(false)

  const downloadHalf = async () => {
    if (busy) return
    setBusy(true)
    try {
      const canvas = await createStripCanvas(input, 1.5)
      downloadCanvas(canvas, stripFilename(input).replace('.png', '-half.png'))
      notify('Your half of the strip was saved.')
    } catch {
      notify('Could not render your half. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen sent">
      <header className="result-header">
        <div className="topbar">
          <span className="brand">SIDEB</span>
          <span className="topbar-meta">2 Cities Co-op · left half locked</span>
          <button type="button" className="quiet small" onClick={onRestart}>
            Start over
          </button>
        </div>
      </header>

      <div className="sent-grid">
        <div className="sent-copy">
          <p className="eyebrow">
            <span className="live-dot" /> Halfway developed
          </p>
          <h1 className="display">
            Your half is<br />
            in the <em>darkroom</em>.
          </h1>
          <p className="sent-sub">
            Four frames are saved and waiting for{' '}
            {draft.cityB || 'the other city'}. Send the link — they open it,
            shoot the right-hand four to the same song, and the full 2×4 strip
            develops on their side.
          </p>
          <ShareLink url={link} onCopy={onCopyLink} copied={copied} />
          <div className="sent-actions">
            <button
              type="button"
              className="cta"
              onClick={() => void downloadHalf()}
              disabled={busy}
            >
              {busy ? 'Rendering…' : 'Download my half'}
            </button>
            <span className="micro-label">
              The link works without an account
            </span>
          </div>
        </div>
        <div className="sent-preview">
          <div className="preview-stage static">
            <StripCanvas input={input} className="preview-canvas" />
          </div>
          <p className="sent-preview-note">
            The right column stays open until they finish.
          </p>
        </div>
      </div>
    </div>
  )
}
