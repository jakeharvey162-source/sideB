import { useState } from 'react'
import {
  FILTER_OPTIONS,
  FRAME_OPTIONS,
  stripInput,
  type Draft,
} from '../lib/draft'
import { CSS_FILTERS } from '../lib/strip'
import { GRAIN_FILTERS } from '../../shared/filters'
import type { FilterId } from '../../shared/types'
import { SoundToggle, StripCanvas, ThemeTag } from './bits'

type Props = {
  draft: Draft
  role: 'host' | 'guest'
  posesA: string[]
  posesB: string[]
  saving: boolean
  onChange: (patch: Partial<Draft>) => void
  onRetake: (index: number) => void
  onRetakeAll: () => void
  onFinish: () => void
  onBack: () => void
  /** The host's chosen filter, for co-op guests who want to match it. */
  hostFilter?: FilterId
}

export function Studio({
  draft,
  role,
  posesA,
  posesB,
  saving,
  onChange,
  onRetake,
  onRetakeAll,
  onFinish,
  onBack,
  hostFilter,
}: Props) {
  const own = role === 'guest' ? posesB : posesA
  const combined =
    draft.mode === 'coop' ? [...posesA, ...posesB] : posesA
  const input = stripInput(draft, combined)
  const track = draft.track
  const [zoom, setZoom] = useState(false)

  return (
    <div className="screen studio">
      <header className="booth-header">
        <button
          type="button"
          className="back-btn"
          onClick={onBack}
          aria-label="Back to the booth"
        >
          ←
        </button>
        <div className="booth-title">
          <span className="micro-label">The darkroom · frame by frame</span>
          <h1>Make it yours.</h1>
        </div>
        <div className="booth-tools">
          <ThemeTag theme={draft.theme} />
          {track && <span className="track-chip">{track.title}</span>}
          <SoundToggle />
        </div>
      </header>

      <div className="studio-grid">
        <div className="studio-preview">
          <div className="preview-head">
            <span className="micro-label">Strip preview</span>
            <button
              type="button"
              className="pill"
              onClick={() => setZoom((z) => !z)}
            >
              {zoom ? 'Fit strip' : 'Zoom in'}
            </button>
          </div>
          <div className={`preview-stage ${zoom ? 'zoom' : ''}`}>
            <StripCanvas input={input} className="preview-canvas" />
          </div>

          <div className="retake-strip">
            <div className="retake-head">
              <span className="micro-label">
                {draft.mode === 'coop'
                  ? role === 'guest'
                    ? 'Your frames · right column'
                    : 'Your frames · left column'
                  : 'Your frames'}
              </span>
              <button type="button" className="quiet small" onClick={onRetakeAll}>
                Retake all four
              </button>
            </div>
            <div className="retake-thumbs">
              {own.map((pose, i) => (
                <button
                  type="button"
                  key={i}
                  className="retake-thumb"
                  onClick={() => onRetake(i)}
                  title={`Retake frame ${i + 1}`}
                >
                  <img
                    src={pose}
                    alt={`Frame ${i + 1}`}
                    style={{ filter: CSS_FILTERS[draft.filter] }}
                  />
                  <span>Retake {i + 1}</span>
                </button>
              ))}
            </div>
            {draft.mode === 'coop' && (
              <p className="retake-note">
                {role === 'guest'
                  ? `Left four by ${draft.nameA || draft.cityA}.`
                  : `${draft.cityB || 'Your person'} shoots the right four after you send the link.`}
              </p>
            )}
          </div>
        </div>

        <div className="studio-controls">
          <section className="control-block">
            <div className="control-head">
              <span className="section-num">01</span>
              <h2>Film look</h2>
              {draft.mode === 'coop' && role === 'guest' && hostFilter && (
                <button
                  type="button"
                  className={`pill ${draft.filter === hostFilter ? 'on' : ''}`}
                  onClick={() => onChange({ filter: hostFilter })}
                  title="Use the same filter as the other half"
                >
                  {draft.filter === hostFilter ? 'Matched' : 'Match the other half'}
                </button>
              )}
            </div>
            <div className="filter-grid">
              {FILTER_OPTIONS.map((filter) => (
                <button
                  type="button"
                  key={filter.id}
                  className={`filter-tile ${draft.filter === filter.id ? 'selected' : ''}`}
                  onClick={() => onChange({ filter: filter.id })}
                >
                  <span className="filter-swatch">
                    {own[0] ? (
                      <img
                        src={own[0]}
                        alt=""
                        style={{ filter: CSS_FILTERS[filter.id] }}
                      />
                    ) : (
                      <span className="swatch-empty" />
                    )}
                  </span>
                  <span className="filter-label">{filter.label}</span>
                  <span className="filter-note">{filter.note}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="control-block">
            <div className="control-head">
              <span className="section-num">02</span>
              <h2>Strip frame</h2>
            </div>
            <div className="frame-grid">
              {FRAME_OPTIONS.map((frame) => (
                <button
                  type="button"
                  key={frame.id}
                  className={`frame-tile ${draft.frame === frame.id ? 'selected' : ''}`}
                  onClick={() => onChange({ frame: frame.id })}
                >
                  <span className={`frame-swatch ${frame.id}`}>
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="filter-label">{frame.label}</span>
                  <span className="filter-note">{frame.note}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="control-block">
            <div className="control-head">
              <span className="section-num">03</span>
              <h2>Little details</h2>
            </div>
            <div className="toggle-list">
              <label className="switch-row">
                <span>
                  <strong>Date stamp</strong>
                  <small>Orange film date on every frame</small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.showDate}
                  onChange={(e) => onChange({ showDate: e.target.checked })}
                />
                <span className="switch" aria-hidden="true" />
              </label>
              <label className="switch-row">
                <span>
                  <strong>City names</strong>
                  <small>
                    {draft.mode === 'coop'
                      ? 'Both cities and names in the footer'
                      : 'Your city and name in the footer'}
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.showCities}
                  onChange={(e) => onChange({ showCities: e.target.checked })}
                />
                <span className="switch" aria-hidden="true" />
              </label>
              <label className="switch-row">
                <span>
                  <strong>Film grain</strong>
                  <small>
                    {GRAIN_FILTERS.has(draft.filter)
                      ? 'Adds the printed-film texture to 90s Warm Film and Seoul B&W'
                      : 'On by default; the filmy filters add grain automatically'}
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.showGrain}
                  onChange={(e) => onChange({ showGrain: e.target.checked })}
                />
                <span className="switch" aria-hidden="true" />
              </label>
            </div>
          </section>

          <div className="studio-actions">
            <button
              type="button"
              className="cta large"
              onClick={onFinish}
              disabled={saving}
            >
              {saving
                ? 'Developing…'
                : draft.mode === 'coop'
                  ? role === 'guest'
                    ? 'Finish & develop the strip'
                    : 'Send the Link'
                  : 'Develop the strip'}
            </button>
            <p className="studio-note">
              {draft.mode === 'coop'
                ? role === 'guest'
                  ? 'This locks your four frames beside theirs and develops the full 2×4 strip.'
                  : 'Saves your four frames and gives you a link to send. They shoot the right half from their own city.'
                : 'Renders the full strip at print resolution, ready to download.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
