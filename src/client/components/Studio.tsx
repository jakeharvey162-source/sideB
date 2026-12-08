import { useState, useRef, useCallback, useEffect } from 'react'
import {
  FRAME_OPTIONS,
  stripInput,
  type Draft,
} from '../lib/draft'
import { CSS_FILTERS } from '../lib/strip'
import { FILTER_OPTIONS, GRAIN_FILTERS } from '../../shared/filters'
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

  // Paint partner's face state (host only)
  const [paintPartnerOpen, setPaintPartnerOpen] = useState(false)
  const [surpriseReveal, setSurpriseReveal] = useState(draft.surpriseReveal)
  const [partnerMaskDataUrl, setPartnerMaskDataUrl] = useState(draft.partnerMaskDataUrl)
  const [brushSize, setBrushSize] = useState(8)
  const [opacity, setOpacity] = useState(0.7)
  const [color, setColor] = useState('#ff0000')
  const [tool, setTool] = useState<'brush' | 'airbrush' | 'eraser'>('brush')
  const [preset, setPreset] = useState<string | null>(null)
  const presets = [
    { name: 'Clean', color: '#ffffff', brushSize: 3, opacity: 0.3 },
    { name: 'K-Pop Blush & Freckles', color: '#ff6b6b', brushSize: 4, opacity: 0.5 },
    { name: 'Spidey Mask', color: '#ff0000', brushSize: 8, opacity: 0.8 },
    { name: 'Gothic Clown', color: '#000000', brushSize: 6, opacity: 0.9 },
    { name: 'Blue Avatar Stripes', color: '#3b82f6', brushSize: 3, opacity: 0.4 },
  ]

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null)
  const undoStackRef = useRef<ImageData[]>([])
  const [canUndo, setCanUndo] = useState(false)

  // Initialize canvas
  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = 256
    canvas.height = 256
    ctxRef.current = ctx
    ctx.fillStyle = '#f0f0f0'
    ctx.fillRect(0, 0, 256, 256)
    // Draw face template guide
    ctx.strokeStyle = '#ccc'
    ctx.lineWidth = 1
    // Oval face
    ctx.beginPath()
    ctx.ellipse(128, 128, 90, 110, 0, 0, Math.PI * 2)
    ctx.stroke()
    // Eyes
    ctx.beginPath()
    ctx.ellipse(95, 100, 20, 12, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(161, 100, 20, 12, 0, 0, Math.PI * 2)
    ctx.stroke()
    // Mouth
    ctx.beginPath()
    ctx.ellipse(128, 170, 30, 15, 0, 0, Math.PI)
    ctx.stroke()
    // Nose
    ctx.beginPath()
    ctx.ellipse(128, 140, 8, 15, 0, 0, Math.PI * 2)
    ctx.stroke()
  }, [])

  useEffect(() => {
    if (paintPartnerOpen) {
      setTimeout(initCanvas, 50)
    }
  }, [paintPartnerOpen, initCanvas])

  const draw = useCallback(
    (x: number, y: number) => {
      const ctx = ctxRef.current
      if (!ctx) return
      if (tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out'
        ctx.beginPath()
        ctx.arc(x, y, brushSize, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
      } else {
        ctx.globalAlpha = opacity
        ctx.fillStyle = color
        if (tool === 'airbrush') {
          for (let i = 0; i < 5; i++) {
            ctx.beginPath()
            ctx.arc(x + (Math.random() - 0.5) * brushSize * 2, y + (Math.random() - 0.5) * brushSize * 2, brushSize * 0.5, 0, Math.PI * 2)
            ctx.fill()
          }
        } else {
          ctx.beginPath()
          ctx.arc(x, y, brushSize, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.globalAlpha = 1
      }
    },
    [color, brushSize, opacity, tool],
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const x = (e.clientX - rect.left) * scaleX
      const y = (e.clientY - rect.top) * scaleY

      if (ctxRef.current) {
        undoStackRef.current.push(ctxRef.current.getImageData(0, 0, canvas.width, canvas.height))
        setCanUndo(true)
      }

      isDrawingRef.current = true
      lastPointRef.current = { x, y }
      draw(x, y)
    },
    [draw],
  )

  const isDrawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current) return
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const x = (e.clientX - rect.left) * scaleX
      const y = (e.clientY - rect.top) * scaleY
      draw(x, y)
      lastPointRef.current = { x, y }
    },
    [draw],
  )

  const handleMouseUp = useCallback(() => {
    isDrawingRef.current = false
    lastPointRef.current = null
  }, [])

  const handleUndo = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx || undoStackRef.current.length === 0) return
    const lastState = undoStackRef.current.pop()
    if (lastState) {
      ctx.putImageData(lastState, 0, 0)
      setCanUndo(undoStackRef.current.length > 0)
    }
  }, [])

  const handleClear = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = ctxRef.current
    if (!canvas || !ctx) return
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    setCanUndo(true)
    ctx.fillStyle = '#f0f0f0'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    // Redraw template guide
    ctx.strokeStyle = '#ccc'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(128, 128, 90, 110, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(95, 100, 20, 12, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(161, 100, 20, 12, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(128, 170, 30, 15, 0, 0, Math.PI)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(128, 140, 8, 15, 0, 0, Math.PI * 2)
    ctx.stroke()
  }, [])

  const applyPreset = useCallback(
    (p: typeof presets[number]) => {
      setPreset(p.name)
      setColor(p.color)
      setBrushSize(p.brushSize)
      setOpacity(p.opacity)
      const ctx = ctxRef.current
      const canvas = canvasRef.current
      if (!ctx || !canvas) return
      undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
      setCanUndo(true)
      ctx.globalAlpha = p.opacity
      ctx.fillStyle = p.color
      if (p.name === 'K-Pop Blush & Freckles') {
        ctx.beginPath()
        ctx.ellipse(95, 110, 25, 15, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(161, 110, 25, 15, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#8b4513'
        ctx.globalAlpha = 0.6
        for (let i = 0; i < 20; i++) {
          ctx.beginPath()
          ctx.arc(70 + Math.random() * 110, 80 + Math.random() * 60, 1.5, 0, Math.PI * 2)
          ctx.fill()
        }
      } else if (p.name === 'Spidey Mask') {
        ctx.globalAlpha = 0.6
        ctx.fillStyle = p.color
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.globalCompositeOperation = 'destination-out'
        ctx.beginPath()
        ctx.ellipse(95, 100, 25, 15, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(161, 100, 25, 15, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
      } else if (p.name === 'Gothic Clown') {
        ctx.globalAlpha = 0.8
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#ffffff'
        ctx.globalAlpha = 0.9
        ctx.beginPath()
        ctx.ellipse(95, 100, 30, 20, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(161, 100, 30, 20, 0, 0, Math.PI * 2)
        ctx.fill()
      } else if (p.name === 'Blue Avatar Stripes') {
        ctx.globalAlpha = 0.5
        ctx.fillStyle = p.color
        for (let i = 0; i < canvas.width; i += 20) {
          ctx.fillRect(i, 0, 10, canvas.height)
        }
      }
      ctx.globalAlpha = 1
    },
    [],
  )

  const handleBake = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dataURL = canvas.toDataURL('image/png')
    setPartnerMaskDataUrl(dataURL)
    setPaintPartnerOpen(false)
  }, [])

  // Update draft when partnerMaskDataUrl changes
  if (partnerMaskDataUrl !== draft.partnerMaskDataUrl || surpriseReveal !== draft.surpriseReveal) {
    onChange({
      partnerMaskDataUrl,
      surpriseReveal,
    })
  }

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

          {/* Paint Partner's Face drawer - only for co-op hosts */}
          {draft.mode === 'coop' && role === 'host' && (
            <section className="control-block">
              <div className="control-head">
                <span className="section-num">04</span>
                <h2>Paint Partner's Face</h2>
              </div>
              <div style={{ padding: '12px', background: 'rgba(11,11,11,0.6)', borderRadius: 8, border: '1px solid var(--muted)' }}>
                <p style={{ fontSize: '11px', color: '#888', marginBottom: '8px' }}>
                  Create a custom face mask for your person. Draw on the 2D face template below — it will be applied to their camera view when they open your link.
                </p>
                <button
                  type="button"
                  className="pill"
                  onClick={() => setPaintPartnerOpen((v) => !v)}
                  style={{ marginBottom: '12px' }}
                >
                  {paintPartnerOpen ? 'Close Paint' : 'Paint Partner\u2019s Face (Surprise!)'}
                </button>

                {paintPartnerOpen && (
                  <div>
                    <canvas
                      ref={canvasRef}
                      width={256}
                      height={256}
                      onMouseDown={handleMouseDown}
                      onMouseMove={handleMouseMove}
                      onMouseUp={handleMouseUp}
                      onMouseLeave={handleMouseUp}
                      style={{ border: '1px solid #ccc', borderRadius: 4, cursor: 'crosshair', display: 'block' }}
                    />

                    <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" className={`tool-btn ${tool === 'brush' ? 'active' : ''}`} onClick={() => setTool('brush')} style={{ minHeight: 36, padding: '4px 8px', fontSize: '11px' }}>Brush</button>
                      <button type="button" className={`tool-btn ${tool === 'airbrush' ? 'active' : ''}`} onClick={() => setTool('airbrush')} style={{ minHeight: 36, padding: '4px 8px', fontSize: '11px' }}>Airbrush</button>
                      <button type="button" className={`tool-btn ${tool === 'eraser' ? 'active' : ''}`} onClick={() => setTool('eraser')} style={{ minHeight: 36, padding: '4px 8px', fontSize: '11px' }}>Eraser</button>
                      <button type="button" className="tool-btn" onClick={handleUndo} disabled={!canUndo} style={{ minHeight: 36, padding: '4px 8px', fontSize: '11px' }}>Undo</button>
                      <button type="button" className="tool-btn" onClick={handleClear} style={{ minHeight: 36, padding: '4px 8px', fontSize: '11px' }}>Clear</button>
                    </div>

                    <div style={{ marginTop: '8px', display: 'flex', gap: '4px' }}>
                      {['#ff0000', '#ff6b6b', '#3b82f6', '#000000', '#ffffff', '#ffbd00', '#00ff00'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          style={{ width: 24, height: 24, borderRadius: '50%', border: color === c ? '2px solid #fff' : '1px solid #ccc', background: c, cursor: 'pointer' }}
                          onClick={() => setColor(c)}
                        />
                      ))}
                    </div>

                    <div style={{ marginTop: '8px' }}>
                      <label style={{ fontSize: '11px', color: '#888' }}>
                        Size: {brushSize}px
                        <input type="range" min="1" max="30" value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} style={{ width: '100%' }} />
                      </label>
                    </div>

                    <div style={{ marginTop: '4px' }}>
                      <label style={{ fontSize: '11px', color: '#888' }}>
                        Opacity: {Math.round(opacity * 100)}%
                        <input type="range" min="0.1" max="1" step="0.1" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} style={{ width: '100%' }} />
                      </label>
                    </div>

                    <div style={{ marginTop: '8px', display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {presets.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          style={{ minHeight: 32, padding: '4px 8px', fontSize: '10px', background: preset === p.name ? 'var(--accent)' : 'transparent', border: '1px solid var(--muted)', borderRadius: 4, color: '#f6f4ef', cursor: 'pointer' }}
                          onClick={() => applyPreset(p)}
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>

                    <div style={{ marginTop: '12px', display: 'flex', gap: '8px' }}>
                      <button type="button" className="cta small" onClick={handleBake}>Save Mask</button>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#888' }}>
                        <input type="checkbox" checked={surpriseReveal} onChange={(e) => setSurpriseReveal(e.target.checked)} />
                        Surprise Reveal Mode
                      </label>
                    </div>

                    {partnerMaskDataUrl && (
                      <p style={{ fontSize: '10px', color: '#888', marginTop: '8px' }}>
                        Mask saved! Person B will see it when they open your link.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          <div className="studio-actions">
            <button
              type="button"
              className="cta large"
              onClick={() => {
                // Update draft with partner mask data
                onChange({
                  partnerMaskDataUrl,
                  surpriseReveal,
                })
                onFinish()
              }}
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
