import { useEffect, useRef, useState } from 'react'
import type { Layout, Mode, ThemeId, Track } from '../../shared/types'
import { loadLyrics } from '../lib/api'
import { music } from '../lib/audio'
import {
  LAYOUT_OPTIONS,
  THEME_OPTIONS,
  type Draft,
} from '../lib/draft'
import { SoundToggle, Vinyl } from './bits'
import { MusicPicker } from './MusicPicker'

type Props = {
  draft: Draft
  onChange: (patch: Partial<Draft>) => void
  onStart: () => void
  onLive: () => void
}

export function Landing({ draft, onChange, onStart, onLive }: Props) {
  const [, setPreviewing] = useState(false)
  const pending = useRef('')
  useEffect(() => {
    const id = window.setInterval(
      () => setPreviewing(music.isPlaying && !music.isMuted),
      400,
    )
    return () => window.clearInterval(id)
  }, [])

  const pickTrack = async (track: Track) => {
    pending.current = track.id
    onChange({ track })
    void music.play(track)
    if (track.syncedLyrics || !track.previewUrl) return
    const lyrics = await loadLyrics(track)
    if (lyrics && pending.current === track.id)
      onChange({ track: { ...track, syncedLyrics: lyrics } })
  }

  return (
    <div className="landing">
      <aside className="rail" aria-hidden="true">
        <span className="rail-mark">SB</span>
        <span className="rail-text">4 poses · 1 song · 2 cities</span>
        <span className="rail-year">2026</span>
      </aside>
      <main className="landing-main">
        <div className="topbar">
          <span className="brand">SIDEB</span>
          <span className="topbar-meta">A photobooth for two cities</span>
          <SoundToggle />
        </div>

        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Est. 2026 · no account, no app</p>
            <h1 className="display">
              Half the <em>strip</em>,<br />
              the whole <em>heart</em>.
            </h1>
            <p className="hero-sub">
              Four poses to one real song in a warm little booth. Solo, or split
              a strip with the person three timezones away: you shoot the left
              four, they open your link and shoot the right.
            </p>
            <div className="hero-actions">
              <a className="cta large" href="#booth">
                Step inside
              </a>
              <span className="hero-note">
                Camera stays in your browser.
                <br />
                No camera? Demo mode does the lot.
              </span>
            </div>
          </div>
          <div className="hero-stage">
            <div className="hero-disc">
              <Vinyl track={draft.track} />
            </div>
            <div className="hero-strip-wrap">
              <div className="demo-strip black">
                <div className="demo-strip-head">
                  <span>SIDEB</span>
                  <span>4 POSES · 1 SONG</span>
                </div>
                <div className="demo-strip-photos">
                  <img src="/celeb-lisa.jpg" alt="" />
                  <img src="/celeb-1.jpg" alt="" />
                  <img src="/celeb-2.jpg" alt="" />
                  <img src="/celeb-3.jpg" alt="" />
                </div>
                <div className="demo-strip-foot">
                  <span>Johannesburg — Seoul</span>
                  <span>26 12 05</span>
                </div>
              </div>
            </div>
            <p className="hero-strip-caption">
              No. 001 — the distance issue
            </p>
          </div>
        </section>

        <section className="picker" id="booth">
          <div className="section-head">
            <span className="section-num">01</span>
            <h2>Choose your booth</h2>
            <span className="section-hint">
              {draft.mode === 'coop' ? '2×4 split strip' : '1×4, 2×2 or album'}
            </span>
          </div>
          <div className="modes">
            <ModeCard
              active={draft.mode === 'solo'}
              index="A"
              kicker="Solo booth"
              title={
                <>
                  One of you.
                  <br />
                  Four frames.
                </>
              }
              copy="A classic vertical strip for your mirror, a 2×2 grid for the fridge, or a collector strip with the album art pressed into the footer."
              meta="1×4 strip · 2×2 grid · album"
              onClick={() => onChange({ mode: 'solo' })}
            />
            <ModeCard
              active={draft.mode === 'coop'}
              index="B"
              kicker="2 Cities / Co-op"
              title={
                <>
                  Two cities.
                  <br />
                  One strip.
                </>
              }
              copy="You shoot the left four poses. Send the link, and they shoot the right four beside your photos with a ghost alignment guide — to the exact same song."
              meta="2×4 split strip · share link"
              onClick={() =>
                onChange({
                  mode: 'coop',
                  layout: draft.layout === 'album' ? 'strip' : draft.layout,
                })
              }
            />
          </div>
          {draft.mode === 'coop' && (
            <div className="coop-live-note">
              <div>
                <span className="micro-label">Optional · live room</span>
                <p>
                  Want to see each other while you shoot? Open a live camera
                  room first, then take one picture together.
                </p>
              </div>
              <button type="button" className="pill" onClick={onLive}>
                Open a live room →
              </button>
            </div>
          )}
          {draft.mode === 'solo' && (
            <div className="layout-row">
              <span className="micro-label">Strip format</span>
              {LAYOUT_OPTIONS.map((layout) => (
                <button
                  type="button"
                  key={layout.id}
                  className={`pill ${draft.layout === layout.id ? 'on' : ''}`}
                  onClick={() => onChange({ layout: layout.id as Layout })}
                  title={layout.note}
                >
                  {layout.label}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="picker">
          <div className="section-head">
            <span className="section-num">02</span>
            <h2>Set the mood</h2>
            <span className="section-hint">Switch themes any time</span>
          </div>
          <div className="themes">
            {THEME_OPTIONS.map((theme) => (
              <button
                type="button"
                key={theme.id}
                className={`theme-card ${draft.theme === theme.id ? 'selected' : ''}`}
                onClick={() => onChange({ theme: theme.id as ThemeId })}
              >
                <span className={`theme-preview ${theme.id}`}>
                  {theme.id === 'editorial' ? (
                    <>
                      <span className="tp-serif">Aa</span>
                      <span className="tp-line">4 POSES · 1 SONG</span>
                    </>
                  ) : (
                    <>
                      <span className="tp-cd" />
                      <span className="tp-ribs" />
                    </>
                  )}
                </span>
                <span className="theme-copy">
                  <span className="theme-name">{theme.label}</span>
                  <span className="theme-note">{theme.note}</span>
                </span>
                <span className="theme-radio" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        <section className="picker" id="music">
          <div className="section-head">
            <span className="section-num">03</span>
            <h2>Pick the song</h2>
            <span className="section-hint">
              Live previews · synced lyrics · no account
            </span>
          </div>
          <MusicPicker track={draft.track} onSelect={(track) => void pickTrack(track)} />
        </section>

        <div className="start-bar">
          <div className="start-summary">
            <span className="micro-label">Your booth</span>
            <p>
              {draft.mode === 'coop'
                ? '2 Cities Co-op · 2×4 split strip'
                : `Solo · ${
                    draft.layout === 'grid'
                      ? '2×2 grid'
                      : draft.layout === 'album'
                        ? 'album collector strip'
                        : '1×4 strip'
                  }`}
              <span className="dot" />
              {draft.theme === 'editorial'
                ? 'Editorial Minimal'
                : 'Velvet CD Studio'}
              <span className="dot" />
              {draft.track?.title ?? 'No track yet'}
            </p>
          </div>
          <button type="button" className="cta large" onClick={onStart}>
            {draft.mode === 'coop' ? 'Open the co-op booth' : 'Open the booth'}
            <span aria-hidden="true"> →</span>
          </button>
        </div>

        <footer className="landing-foot">
          <span>SIDEB STUDIO · EST. 2026</span>
          <span>30-second previews · synced lyrics via LRCLIB</span>
          <span>4 poses · 1 song · 2 cities</span>
        </footer>
      </main>
    </div>
  )
}

function ModeCard(props: {
  active: boolean
  index: string
  kicker: string
  title: React.ReactNode
  copy: string
  meta: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`mode-card ${props.active ? 'selected' : ''}`}
      onClick={props.onClick}
      aria-pressed={props.active}
    >
      <span className="mode-top">
        <span className="mode-kicker">{props.kicker}</span>
        <span className="mode-radio" aria-hidden="true">
          {props.active ? '●' : '○'}
        </span>
      </span>
      <span className="mode-title">{props.title}</span>
      <span className="mode-copy">{props.copy}</span>
      <span className="mode-foot">
        <span className="mode-meta">{props.meta}</span>
        <span className="mode-index">{props.index}</span>
      </span>
    </button>
  )
}