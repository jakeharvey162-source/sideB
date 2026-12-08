import { useEffect, useRef, useState, useCallback } from 'react'

type Preset = {
  name: string
  color: string
  brushSize: number
  opacity: number
}

export function FacePaint({
  videoRef,
  onFacePainted,
  onCancel
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>
  onFacePainted: (imageDataURL: string) => void
  onCancel: () => void
}) {
  const [brushSize, setBrushSize] = useState(8)
  const [opacity, setOpacity] = useState(0.7)
  const [color, setColor] = useState('#ff0000')
  const [tool, setTool] = useState<'brush' | 'airbrush' | 'eraser'>('brush')
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null)
  const [presets, setPresets] = useState<Preset[]>([
    { name: 'Clean', color: '#ffffff', brushSize: 3, opacity: 0.3 },
    {
      name: 'K-Pop Blush & Freckles',
      color: '#ff6b6b',
      brushSize: 4,
      opacity: 0.5,
    },
    { name: 'Spidey Mask', color: '#ff0000', brushSize: 8, opacity: 0.8 },
    {
      name: 'Gothic Clown',
      color: '#000000',
      brushSize: 6,
      opacity: 0.9,
    },
    { name: 'Blue Avatar Stripes', color: '#3b82f6', brushSize: 3, opacity: 0.4 },
  ])

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null)
  const paintCanvasRef = useRef<HTMLCanvasElement>(null)
  const paintCtxRef = useRef<CanvasRenderingContext2D | null>(null)

  // Face tracking state
  const [faceLandmarks, setFaceLandmarks] = useState<any[]>([])
  const [isTracking, setIsTracking] = useState(false)

  // Animation frame ref
  const animationFrameRef = useRef<number | null>(null)
  // Drawing state
  const isDrawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  // Undo stack for paint canvas only
  const undoStackRef = useRef<ImageData[]>([])
  const [canUndo, setCanUndo] = useState(false)

  // Load MediaPipe FaceLandmarker from jsDelivr CDN
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let mounted = true

    const loadMediaPipe = async () => {
      try {
        // @ts-ignore
        const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs')
        const { FilesetResolver, FaceLandmarker } = vision

        const wasmFileset = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        )

        const landmarker = await FaceLandmarker.createFromOptions(wasmFileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          minFaceDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })

        // Store reference for cleanup
        // @ts-ignore
        window.__faceLandmarker = landmarker

        // Start video tracking loop
        let lastTimestamp = 0

        const track = () => {
          if (!mounted || !video || !video.videoWidth) return

          try {
            const timestamp = Date.now()
            const result = landmarker.detectForVideo(video, timestamp)

            if (result.landmarks && result.landmarks.length > 0) {
              setFaceLandmarks(result.landmarks[0])
              setIsTracking(true)
            } else {
              setIsTracking(false)
            }
          } catch (e) {
            // Ignore detection errors
          }

          animationFrameRef.current = requestAnimationFrame(track)
        }

        // Wait for video to be playing
        const checkVideo = () => {
          if (!mounted) return
          if (video.readyState >= 2 && video.videoWidth > 0) {
            lastTimestamp = Date.now()
            track()
          } else {
            setTimeout(checkVideo, 100)
          }
        }

        checkVideo()
      } catch (e) {
        console.error('Failed to load MediaPipe:', e)
        setIsTracking(false)
      }
    }

    void loadMediaPipe()

    return () => {
      mounted = false
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
  }, [videoRef])

  // Initialize canvases
  useEffect(() => {
    // Main canvas - shows video + landmarks + paint strokes
    const mainCanvas = canvasRef.current
    if (!mainCanvas) return

    const mainCtx = mainCanvas.getContext('2d')
    if (!mainCtx) return
    ctxRef.current = mainCtx

    // Paint canvas - where user draws, sits on top of video
    const paintCanvas = paintCanvasRef.current
    if (!paintCanvas) return

    const paintCtx = paintCanvas.getContext('2d')
    if (!paintCtx) return
    paintCtxRef.current = paintCtx

    // Set both canvas sizes to match video
    const video = videoRef.current
    if (video && video.videoWidth > 0) {
      mainCanvas.width = video.videoWidth
      mainCanvas.height = video.videoHeight
      paintCanvas.width = video.videoWidth
      paintCanvas.height = video.videoHeight
    }
  }, [videoRef])

  // Draw video frame + landmarks on main canvas
  useEffect(() => {
    const mainCanvas = canvasRef.current
    const mainCtx = ctxRef.current
    const paintCanvas = paintCanvasRef.current
    const paintCtx = paintCtxRef.current
    const video = videoRef.current

    if (!mainCanvas || !mainCtx || !video || !video.videoWidth) return

    // Set canvas size to match video
    mainCanvas.width = video.videoWidth
    mainCanvas.height = video.videoHeight

    // Draw video frame as background on main canvas
    mainCtx.drawImage(video, 0, 0, mainCanvas.width, mainCanvas.height)

    // Draw face landmarks
    if (faceLandmarks.length > 0) {
      mainCtx.fillStyle = '#00ff00'
      mainCtx.globalAlpha = 0.5
      faceLandmarks.forEach((lm: { x: number; y: number }) => {
        const x = lm.x * mainCanvas.width
        const y = lm.y * mainCanvas.height
        mainCtx.beginPath()
        mainCtx.arc(x, y, 2, 0, Math.PI * 2)
        mainCtx.fill()
      })
      mainCtx.globalAlpha = 1
    }

    // Draw persistent paint strokes from paint canvas onto main canvas
    if (paintCtx && paintCanvas) {
      mainCtx.globalAlpha = 1
      mainCtx.globalCompositeOperation = 'source-over'
      // Draw the paint canvas content on top of the video
      mainCtx.drawImage(paintCanvas, 0, 0)
      mainCtx.globalCompositeOperation = 'source-over'
    }
  }, [faceLandmarks, videoRef])

  // Drawing function on paint canvas
  const drawOnPaint = useCallback(
    (x: number, y: number) => {
      const paintCtx = paintCtxRef.current
      if (!paintCtx) return

      if (tool === 'eraser') {
        paintCtx.globalCompositeOperation = 'destination-out'
        paintCtx.beginPath()
        paintCtx.arc(x, y, brushSize, 0, Math.PI * 2)
        paintCtx.fill()
        paintCtx.globalCompositeOperation = 'source-over'
      } else {
        paintCtx.globalAlpha = opacity
        paintCtx.fillStyle = color
        if (tool === 'airbrush') {
          // Airbrush: draw with low opacity multiple times
          for (let i = 0; i < 5; i++) {
            paintCtx.beginPath()
            paintCtx.arc(
              x + (Math.random() - 0.5) * brushSize * 2,
              y + (Math.random() - 0.5) * brushSize * 2,
              brushSize * 0.5,
              0,
              Math.PI * 2
            )
            paintCtx.fill()
          }
        } else {
          paintCtx.beginPath()
          paintCtx.arc(x, y, brushSize, 0, Math.PI * 2)
          paintCtx.fill()
        }
        paintCtx.globalAlpha = 1
      }
    },
    [color, brushSize, opacity, tool],
  )

  // Mouse event handlers for paint canvas
  const handlePaintMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = paintCanvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const x = (e.clientX - rect.left) * scaleX
      const y = (e.clientY - rect.top) * scaleY

      // Save current state for undo
      const ctx = paintCtxRef.current
      if (ctx) {
        undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
        setCanUndo(true)
      }

      // Start drawing
      isDrawingRef.current = true
      lastPointRef.current = { x, y }

      drawOnPaint(x, y)
    },
    [drawOnPaint],
  )

  const handlePaintMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current) return

      const canvas = paintCanvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const x = (e.clientX - rect.left) * scaleX
      const y = (e.clientY - rect.top) * scaleY

      drawOnPaint(x, y)
      lastPointRef.current = { x, y }
    },
    [drawOnPaint],
  )

  const handlePaintMouseUp = useCallback(() => {
    isDrawingRef.current = false
    lastPointRef.current = null
  }, [])

  // Apply preset mask
  const applyPreset = useCallback(
    (preset: Preset) => {
      setSelectedPreset(preset.name)
      setColor(preset.color)
      setBrushSize(preset.brushSize)
      setOpacity(preset.opacity)

      // Save state for undo
      const paintCtx = paintCtxRef.current
      if (paintCtx) {
        const paintCanvas = paintCanvasRef.current
        if (paintCanvas) {
          undoStackRef.current.push(paintCtx.getImageData(0, 0, paintCanvas.width, paintCanvas.height))
          setCanUndo(true)
        }
      }

      // Draw preset mask based on preset name
      if (faceLandmarks.length > 0) {
        const w = paintCanvasRef.current?.width || videoRef.current?.videoWidth || 0
        const h = paintCanvasRef.current?.height || videoRef.current?.videoHeight || 0
        if (!w || !h) return
        if (!paintCtx) return

        paintCtx.globalAlpha = preset.opacity
        paintCtx.fillStyle = preset.color

        // Draw blush on cheeks (using landmarks ~234 and ~454 for cheeks)
        if (preset.name === 'K-Pop Blush & Freckles') {
          const pw = paintCanvasRef.current?.width || 0
          const ph = paintCanvasRef.current?.height || 0
          // Left cheek
          const leftCheek = faceLandmarks[234]
          if (leftCheek) {
            const x = leftCheek.x * pw
            const y = leftCheek.y * ph
            paintCtx.beginPath()
            paintCtx.ellipse(x, y, 30, 20, 0, 0, Math.PI * 2)
            paintCtx.fill()
          }
          // Right cheek
          const rightCheek = faceLandmarks[454]
          if (rightCheek) {
            const x = rightCheek.x * pw
            const y = rightCheek.y * ph
            paintCtx.beginPath()
            paintCtx.ellipse(x, y, 30, 20, 0, 0, Math.PI * 2)
            paintCtx.fill()
          }
          // Freckles
          paintCtx.fillStyle = '#8b4513'
          paintCtx.globalAlpha = 0.6
          for (let i = 0; i < 20; i++) {
            const idx = Math.floor(Math.random() * faceLandmarks.length)
            const lm = faceLandmarks[idx]
            if (lm) {
              const x = lm.x * pw + (Math.random() - 0.5) * 10
              const y = lm.y * ph + (Math.random() - 0.5) * 10
              paintCtx.beginPath()
              paintCtx.arc(x, y, 1.5, 0, Math.PI * 2)
              paintCtx.fill()
            }
          }
        } else if (preset.name === 'Spidey Mask') {
          // Full face mask
          paintCtx.globalAlpha = 0.6
          paintCtx.fillStyle = preset.color
          paintCtx.fillRect(0, 0, w, h)
          // Cut out eyes
          paintCtx.globalCompositeOperation = 'destination-out'
          paintCtx.beginPath()
          paintCtx.ellipse(w * 0.35, h * 0.4, 25, 15, 0, 0, Math.PI * 2)
          paintCtx.fill()
          paintCtx.beginPath()
          paintCtx.ellipse(w * 0.65, h * 0.4, 25, 15, 0, 0, Math.PI * 2)
          paintCtx.fill()
          paintCtx.globalCompositeOperation = 'source-over'
        } else if (preset.name === 'Gothic Clown') {
          // Black and white face paint
          paintCtx.globalAlpha = 0.8
          paintCtx.fillStyle = '#000000'
          paintCtx.fillRect(0, 0, w, h)
          // White areas around eyes
          paintCtx.fillStyle = '#ffffff'
          paintCtx.globalAlpha = 0.9
          paintCtx.beginPath()
          paintCtx.ellipse(w * 0.35, h * 0.35, 40, 30, 0, 0, Math.PI * 2)
          paintCtx.fill()
          paintCtx.beginPath()
          paintCtx.ellipse(w * 0.65, h * 0.35, 40, 30, 0, 0, Math.PI * 2)
          paintCtx.fill()
        } else if (preset.name === 'Blue Avatar Stripes') {
          // Vertical stripes
          paintCtx.globalAlpha = 0.5
          paintCtx.fillStyle = preset.color
          for (let i = 0; i < w; i += 20) {
            paintCtx.fillRect(i, 0, 10, h)
          }
        }

        paintCtx.globalAlpha = 1
      }
    },
    [faceLandmarks],
  )

  // Undo
  const handleUndo = useCallback(() => {
    const paintCtx = paintCtxRef.current
    if (!paintCtx || undoStackRef.current.length === 0) return

    const lastState = undoStackRef.current.pop()
    if (lastState) {
      paintCtx.putImageData(lastState, 0, 0)
      setCanUndo(undoStackRef.current.length > 0)
    }
  }, [])

  // Clear
  const handleClear = useCallback(() => {
    const canvas = paintCanvasRef.current
    const ctx = paintCtxRef.current
    if (!canvas || !ctx) return

    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    setCanUndo(true)

    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }, [])

  // Handle bake and capture
  const handleBake = useCallback(() => {
    if (!paintCanvasRef.current) return

    const paintCanvas = paintCanvasRef.current
    // Draw video onto paint canvas first, then export
    const video = videoRef.current
    if (video && paintCtxRef.current) {
      paintCtxRef.current.drawImage(video, 0, 0, paintCanvas.width, paintCanvas.height)
    }

    const dataURL = paintCanvas.toDataURL('image/png')
    onFacePainted(dataURL)
  }, [onFacePainted, videoRef])

  // Draw face landmarks periodically
  useEffect(() => {
    const mainCanvas = canvasRef.current
    const mainCtx = ctxRef.current
    const paintCanvas = paintCanvasRef.current
    const paintCtx = paintCtxRef.current
    const video = videoRef.current
    if (!mainCanvas || !mainCtx || !video || !video.videoWidth) return

    // Set canvas size to match video
    mainCanvas.width = video.videoWidth
    mainCanvas.height = video.videoHeight
    if (paintCtx && paintCanvas) {
      paintCanvas.width = video.videoWidth
      paintCanvas.height = video.videoHeight
    }

    const drawFrame = () => {
      if (!mainCtx || !mainCanvas || !video) return

      // Draw video frame as background
      mainCtx.drawImage(video, 0, 0, mainCanvas.width, mainCanvas.height)

      // Draw face landmarks
      if (faceLandmarks.length > 0) {
        mainCtx.fillStyle = '#00ff00'
        mainCtx.globalAlpha = 0.5
        faceLandmarks.forEach((lm: { x: number; y: number }) => {
          const x = lm.x * mainCanvas.width
          const y = lm.y * mainCanvas.height
          mainCtx.beginPath()
          mainCtx.arc(x, y, 2, 0, Math.PI * 2)
          mainCtx.fill()
        })
        mainCtx.globalAlpha = 1
      }

      // Draw paint canvas on top
      if (paintCtx && paintCanvas) {
        mainCtx.globalAlpha = 1
        mainCtx.globalCompositeOperation = 'source-over'
        mainCtx.drawImage(paintCanvas, 0, 0)
        mainCtx.globalCompositeOperation = 'source-over'
      }

      animationFrameRef.current = requestAnimationFrame(drawFrame)
    }

    const drawLoop = () => {
      drawFrame()
      animationFrameRef.current = requestAnimationFrame(drawLoop)
    }

    drawLoop()

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
  }, [faceLandmarks, videoRef])

  return (
    <div className="face-paint-screen">
      {/* Cancel button at top */}
      {onCancel && (
        <button
          className="face-paint-cancel"
          onClick={onCancel}
          aria-label="Cancel face paint and return to normal mode"
        >
          ← Back
        </button>
      )}

      <div className="face-paint-split">
        <div className="face-paint-mirror">
          {/* Video element - stays mounted for MediaPipe */}
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="face-paint-video"
          />
          <p>Face Paint AR Mirror</p>
        </div>
        <div className="face-paint-template">
          {/* Main canvas - shows video + landmarks + paint strokes */}
          <canvas
            ref={canvasRef}
            className="face-paint-main-canvas"
            style={{ width: '100%', height: 'auto' }}
          />
          {/* Paint canvas - where user draws, overlay on video */}
          <canvas
            ref={paintCanvasRef}
            className="face-paint-paint-canvas"
            onMouseDown={handlePaintMouseDown}
            onMouseMove={(e: React.MouseEvent<HTMLCanvasElement>) =>
              handlePaintMouseMove(e)
            }
            onMouseUp={handlePaintMouseUp}
            onMouseLeave={handlePaintMouseUp}
            style={{ width: '100%', height: 'auto' }}
          />
          <p>2D Face UV Template</p>
        </div>
      </div>

      <div className="face-paint-controls">
        <h3>Tools</h3>
        <div className="tool-row">
          <button
            className={`tool-btn ${tool === 'brush' ? 'active' : ''}`}
            onClick={() => setTool('brush')}
          >
            Brush
          </button>
          <button
            className={`tool-btn ${tool === 'airbrush' ? 'active' : ''}`}
            onClick={() => setTool('airbrush')}
          >
            Airbrush
          </button>
          <button
            className={`tool-btn ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => setTool('eraser')}
          >
            Eraser
          </button>
          {canUndo && (
            <button className="tool-btn" onClick={handleUndo} disabled={!canUndo}>
              Undo
            </button>
          )}
          <button className="tool-btn" onClick={handleClear}>
            Clear
          </button>
        </div>

        <h3>Colors</h3>
        <div className="color-row">
          {['#ff0000', '#ff6b6b', '#3b82f6', '#000000', '#ffffff', '#ffbd00', '#00ff00'].map(
            (c) => (
              <button
                key={c}
                className={`color-swatch ${color === c ? 'active' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => setColor(c)}
              />
            )
          )}
        </div>

        <h3>Brush Size</h3>
        <input
          type="range"
          min="1"
          max="30"
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          className="slider"
        />
        <span>{brushSize}px</span>

        <h3>Opacity</h3>
        <input
          type="range"
          min="0.1"
          max="1"
          step="0.1"
          value={opacity}
          onChange={(e) => setOpacity(Number(e.target.value))}
          className="slider"
        />
        <span>{Math.round(opacity * 100)}%</span>

        <h3>Quick Presets</h3>
        <div className="preset-row">
          {presets.map((preset) => (
            <button
              key={preset.name}
              className={`preset-btn ${selectedPreset === preset.name ? 'active' : ''}`}
              onClick={() => applyPreset(preset)}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <div style={{ marginTop: '20px' }}>
          <button className="cta large" onClick={handleBake}>
            Bake & Capture
          </button>
        </div>

        <div style={{ marginTop: '10px', fontSize: '12px', color: '#888' }}>
          {isTracking ? 'Face tracking active' : 'Face tracking inactive'}
        </div>
      </div>
    </div>
  )
}