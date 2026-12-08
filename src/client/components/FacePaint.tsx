import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'

type Preset = {
  name: string
  color: string
  brushSize: number
  opacity: number
}

type Landmark = { x: number; y: number; z?: number }

/** A themed stencil drawn in face space, aligned from MediaPipe landmarks. */
type FaceTemplate = {
  id: string
  name: string
  group: 'Christmas' | 'Superhero'
  draw: (
    ctx: CanvasRenderingContext2D,
    face: Landmark[],
    w: number,
    h: number,
  ) => void
}

const facePoint = (face: Landmark[], index: number, w: number, h: number) => {
  const point = face[index]
  return point ? { x: point.x * w, y: point.y * h } : null
}

/**
 * The face oval from four landmarks: 10 is the forehead, 152 the chin and
 * 234 / 454 the cheeks. Everything a stencil needs is derived from it, so the
 * artwork follows the head instead of the frame.
 */
const faceBox = (face: Landmark[], w: number, h: number) => {
  const forehead = facePoint(face, 10, w, h) ?? { x: w / 2, y: h * 0.3 }
  const chin = facePoint(face, 152, w, h) ?? { x: w / 2, y: h * 0.75 }
  const left = facePoint(face, 234, w, h) ?? { x: w * 0.25, y: h * 0.5 }
  const right = facePoint(face, 454, w, h) ?? { x: w * 0.75, y: h * 0.5 }
  return {
    forehead,
    chin,
    left,
    right,
    cx: (left.x + right.x) / 2,
    cy: (forehead.y + chin.y) / 2,
    rx: Math.max(26, Math.abs(right.x - left.x) / 2),
    ry: Math.max(30, Math.abs(chin.y - forehead.y) / 2),
  }
}

/** Paint belongs on the face, so stencils are clipped to the face oval. */
const clipToFace = (
  ctx: CanvasRenderingContext2D,
  face: Landmark[],
  w: number,
  h: number,
) => {
  const box = faceBox(face, w, h)
  ctx.beginPath()
  ctx.ellipse(box.cx, box.cy, box.rx * 1.08, box.ry * 1.06, 0, 0, Math.PI * 2)
  ctx.clip()
  return box
}

/**
 * Paint lives in face space. Each layer is a square canvas covering the face
 * and a little room around it for hats and antlers, and every frame it is
 * mapped back onto the live face box — so a stroke stays on the cheek while
 * the head moves, instead of drying on a screen pixel.
 */
const FACE_UV = 512
const FACE_UV_W = 3.2
const FACE_UV_H = 3.8

type Box = ReturnType<typeof faceBox>

/** Where a face-space layer lands on the frame, for a given face box. */
const faceRect = (box: Box) => ({
  x: box.cx - box.rx * (FACE_UV_W / 2),
  y: box.cy - box.ry * (FACE_UV_H / 2),
  w: box.rx * FACE_UV_W,
  h: box.ry * FACE_UV_H,
})

/** Mirror pixels → face space, for the face the stroke belongs to. */
const toFaceSpace = (x: number, y: number, box: Box) => {
  const rect = faceRect(box)
  return {
    x: ((x - rect.x) / rect.w) * FACE_UV,
    y: ((y - rect.y) / rect.h) * FACE_UV,
  }
}

/** Landmarks → face space, so stencils stay where the face is. */
const faceToFaceSpace = (face: Landmark[], w: number, h: number) => {
  const rect = faceRect(faceBox(face, w, h))
  return face.map((point) => ({
    x: ((point.x * w - rect.x) / rect.w) * FACE_UV,
    y: ((point.y * h - rect.y) / rect.h) * FACE_UV,
  }))
}

/** A stand-in face for the moment before tracking finds anyone. */
const idleBox = (w: number, h: number): Box => {
  const cx = w / 2
  const cy = h / 2
  const rx = Math.max(26, w * 0.17)
  const ry = Math.max(30, h * 0.24)
  return {
    cx,
    cy,
    rx,
    ry,
    forehead: { x: cx, y: cy - ry },
    chin: { x: cx, y: cy + ry },
    left: { x: cx - rx, y: cy },
    right: { x: cx + rx, y: cy },
  }
}

/**
 * Which face box a layer is drawn against. Face 2 with nobody beside you gets
 * a box next to face 1, so its paint does not land on the first person.
 */
const layerBox = (
  layer: 0 | 1,
  faces: Landmark[][],
  primary: Landmark[],
  w: number,
  h: number,
): Box => {
  const own = layer === 1 ? faces[1] : primary
  if (own && own.length) return faceBox(own, w, h)
  const first = primary.length ? primary : faces[0]
  if (layer === 1 && first && first.length) {
    const box = faceBox(first, w, h)
    return { ...box, cx: box.cx + box.rx * 2.2 }
  }
  return idleBox(w, h)
}

// Original artwork only: no licensed characters or logos. The Christmas set is
// seasonal motifs; the superhero set is generic web, star and bolt shapes.
const TEMPLATES: FaceTemplate[] = [
  {
    id: 'santa-hat',
    name: 'Santa Hat',
    group: 'Christmas',
    draw: (ctx, face, w, h) => {
      const box = faceBox(face, w, h)
      const size = box.ry
      const brimY = box.forehead.y + size * 0.06
      const tipX = box.cx + box.rx * 0.62
      const tipY = box.forehead.y - size * 1.1
      ctx.save()
      ctx.fillStyle = '#c8202c'
      ctx.beginPath()
      ctx.moveTo(box.cx - box.rx * 0.98, brimY)
      ctx.quadraticCurveTo(
        box.cx - box.rx * 0.3,
        box.forehead.y - size * 1.25,
        tipX,
        tipY,
      )
      ctx.quadraticCurveTo(
        box.cx + box.rx * 0.72,
        brimY - size * 0.32,
        box.cx + box.rx * 0.98,
        brimY,
      )
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#fffdf7'
      ctx.beginPath()
      ctx.ellipse(box.cx, brimY, box.rx * 1.02, size * 0.17, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(tipX, tipY + size * 0.06, size * 0.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    },
  },
  {
    id: 'snowflakes',
    name: 'Snowflakes',
    group: 'Christmas',
    draw: (ctx, face, w, h) => {
      ctx.save()
      const box = clipToFace(ctx, face, w, h)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
      ctx.lineCap = 'round'
      const spots = [
        { x: box.cx - box.rx * 0.5, y: box.cy - box.ry * 0.24, r: box.rx * 0.3 },
        { x: box.cx + box.rx * 0.55, y: box.cy - box.ry * 0.08, r: box.rx * 0.24 },
        { x: box.cx + box.rx * 0.1, y: box.cy + box.ry * 0.46, r: box.rx * 0.2 },
      ]
      spots.forEach(({ x, y, r }) => {
        ctx.lineWidth = Math.max(1.5, r * 0.12)
        for (let arm = 0; arm < 6; arm += 1) {
          const angle = (Math.PI / 3) * arm
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
          for (const branch of [0.45, 0.75]) {
            const bx = x + Math.cos(angle) * r * branch
            const by = y + Math.sin(angle) * r * branch
            const spread = r * 0.22
            ctx.moveTo(bx, by)
            ctx.lineTo(
              bx + Math.cos(angle + 0.9) * spread,
              by + Math.sin(angle + 0.9) * spread,
            )
            ctx.moveTo(bx, by)
            ctx.lineTo(
              bx + Math.cos(angle - 0.9) * spread,
              by + Math.sin(angle - 0.9) * spread,
            )
          }
          ctx.stroke()
        }
      })
      ctx.restore()
    },
  },
  {
    id: 'candy-cane',
    name: 'Candy Cane Stripes',
    group: 'Christmas',
    draw: (ctx, face, w, h) => {
      ctx.save()
      const box = clipToFace(ctx, face, w, h)
      const stripe = Math.max(6, box.rx * 0.28)
      ctx.fillStyle = 'rgba(200, 32, 44, 0.85)'
      for (
        let x = box.cx - box.rx * 2;
        x < box.cx + box.rx * 2;
        x += stripe * 2
      ) {
        ctx.beginPath()
        ctx.moveTo(x, box.cy + box.ry)
        ctx.lineTo(x + stripe, box.cy + box.ry)
        ctx.lineTo(x + stripe + box.ry * 1.6, box.cy - box.ry)
        ctx.lineTo(x + box.ry * 1.6, box.cy - box.ry)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    },
  },
  {
    id: 'reindeer',
    name: 'Reindeer',
    group: 'Christmas',
    draw: (ctx, face, w, h) => {
      const box = faceBox(face, w, h)
      const size = box.ry
      const nose = facePoint(face, 4, w, h) ?? {
        x: box.cx,
        y: box.chin.y - size * 0.15,
      }
      ctx.save()
      ctx.strokeStyle = '#6b3f1d'
      ctx.lineWidth = Math.max(2, size * 0.09)
      ctx.lineCap = 'round'
      const antler = (side: number) => {
        const baseX = box.cx + side * box.rx * 0.45
        const baseY = box.forehead.y - size * 0.15
        ctx.beginPath()
        ctx.moveTo(baseX, baseY)
        ctx.lineTo(baseX + side * size * 0.28, baseY - size * 0.5)
        ctx.moveTo(baseX + side * size * 0.14, baseY - size * 0.28)
        ctx.lineTo(baseX + side * size * 0.44, baseY - size * 0.34)
        ctx.moveTo(baseX + side * size * 0.24, baseY - size * 0.42)
        ctx.lineTo(baseX + side * size * 0.5, baseY - size * 0.62)
        ctx.stroke()
      }
      antler(-1)
      antler(1)
      ctx.fillStyle = '#d81f2a'
      ctx.beginPath()
      ctx.arc(nose.x, nose.y, size * 0.16, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255, 253, 247, 0.9)'
      ctx.beginPath()
      ctx.ellipse(
        box.cx,
        box.chin.y - size * 0.18,
        box.rx * 0.32,
        size * 0.16,
        0,
        0,
        Math.PI * 2,
      )
      ctx.fill()
      ctx.restore()
    },
  },
  {
    id: 'holly',
    name: 'Holly Cheeks',
    group: 'Christmas',
    draw: (ctx, face, w, h) => {
      ctx.save()
      const box = clipToFace(ctx, face, w, h)
      const sprig = (x: number, y: number, r: number, flip: number) => {
        ctx.fillStyle = '#1f7a3d'
        for (let i = 0; i < 3; i += 1) {
          const angle = -0.9 + i * 0.55
          ctx.beginPath()
          ctx.ellipse(
            x + Math.cos(angle) * r * 0.6 * flip,
            y - Math.abs(Math.sin(angle)) * r * 0.4,
            r * 0.42,
            r * 0.2,
            angle * flip,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
        ctx.fillStyle = '#c8202c'
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath()
          ctx.arc(x + (i - 1) * r * 0.28, y + r * 0.12, r * 0.12, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      sprig(box.cx - box.rx * 0.72, box.cy + box.ry * 0.1, box.rx * 0.34, -1)
      sprig(box.cx + box.rx * 0.72, box.cy + box.ry * 0.1, box.rx * 0.34, 1)
      ctx.restore()
    },
  },
  {
    id: 'web-mask',
    name: 'Web Mask',
    group: 'Superhero',
    draw: (ctx, face, w, h) => {
      ctx.save()
      const box = clipToFace(ctx, face, w, h)
      const leftEye = facePoint(face, 33, w, h) ?? {
        x: box.cx - box.rx * 0.4,
        y: box.cy - box.ry * 0.12,
      }
      const rightEye = facePoint(face, 263, w, h) ?? {
        x: box.cx + box.rx * 0.4,
        y: box.cy - box.ry * 0.12,
      }
      const bridge = facePoint(face, 168, w, h) ?? { x: box.cx, y: box.cy }
      ctx.fillStyle = 'rgba(196, 30, 40, 0.9)'
      ctx.beginPath()
      ctx.ellipse(
        box.cx,
        box.cy - box.ry * 0.28,
        box.rx * 1.05,
        box.ry * 0.62,
        0,
        0,
        Math.PI * 2,
      )
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 253, 247, 0.85)'
      ctx.lineWidth = Math.max(1.5, box.rx * 0.035)
      for (let i = 0; i < 12; i += 1) {
        const angle = (Math.PI / 6) * i
        ctx.beginPath()
        ctx.moveTo(bridge.x, bridge.y)
        ctx.lineTo(
          bridge.x + Math.cos(angle) * box.rx * 1.6,
          bridge.y + Math.sin(angle) * box.ry * 1.6,
        )
        ctx.stroke()
      }
      for (const radius of [0.35, 0.62, 0.95]) {
        ctx.beginPath()
        ctx.ellipse(
          bridge.x,
          bridge.y,
          box.rx * radius,
          box.ry * radius * 0.9,
          0,
          0,
          Math.PI * 2,
        )
        ctx.stroke()
      }
      ctx.globalCompositeOperation = 'destination-out'
      for (const eye of [leftEye, rightEye]) {
        ctx.beginPath()
        ctx.ellipse(
          eye.x + (eye.x < box.cx ? box.rx * 0.12 : -box.rx * 0.12),
          eye.y,
          box.rx * 0.26,
          box.ry * 0.16,
          0,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
      ctx.restore()
    },
  },
  {
    id: 'starburst',
    name: 'Starburst Shield',
    group: 'Superhero',
    draw: (ctx, face, w, h) => {
      ctx.save()
      const box = clipToFace(ctx, face, w, h)
      ctx.fillStyle = 'rgba(38, 84, 168, 0.92)'
      ctx.beginPath()
      ctx.ellipse(
        box.cx,
        box.cy - box.ry * 0.18,
        box.rx * 1.02,
        box.ry * 0.5,
        0,
        0,
        Math.PI * 2,
      )
      ctx.fill()
      ctx.fillStyle = 'rgba(255, 253, 247, 0.95)'
      const spikes = 8
      const inner = box.ry * 0.22
      const outer = box.ry * 0.52
      ctx.beginPath()
      for (let i = 0; i < spikes * 2; i += 1) {
        const radius = i % 2 === 0 ? outer : inner
        const angle = (Math.PI / spikes) * i - Math.PI / 2
        const px = box.cx + Math.cos(angle) * radius
        const py = box.cy - box.ry * 0.18 + Math.sin(angle) * radius * 0.8
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    },
  },
  {
    id: 'bolt',
    name: 'Thunder Bolt',
    group: 'Superhero',
    draw: (ctx, face, w, h) => {
      ctx.save()
      const box = clipToFace(ctx, face, w, h)
      const top = box.forehead.y + box.ry * 0.15
      ctx.fillStyle = 'rgba(255, 196, 33, 0.95)'
      ctx.beginPath()
      ctx.moveTo(box.cx - box.rx * 0.1, top)
      ctx.lineTo(box.cx + box.rx * 0.34, top + box.ry * 0.1)
      ctx.lineTo(box.cx + box.rx * 0.05, box.cy)
      ctx.lineTo(box.cx + box.rx * 0.3, box.cy + box.ry * 0.45)
      ctx.lineTo(box.cx - box.rx * 0.34, box.cy + box.ry * 0.05)
      ctx.lineTo(box.cx - box.rx * 0.05, top + box.ry * 0.18)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    },
  },
]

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
  // Group mode adds a second layer; face 1 keeps the original canvas.
  const paint2CanvasRef = useRef<HTMLCanvasElement>(null)
  const paint2CtxRef = useRef<CanvasRenderingContext2D | null>(null)
  const strokeLayerRef = useRef<0 | 1>(0)
  // The drawer's own <video>. Sharing the parent's ref would null it out for
  // the live room the moment this drawer unmounted.
  const videoEl = useRef<HTMLVideoElement>(null)
  // Transparent surface laid exactly on the mirror: it takes the strokes and
  // is never drawn into, so the painter always has the face under the finger.
  const overlayRef = useRef<HTMLCanvasElement>(null)

  // Face tracking state
  const [faceLandmarks, setFaceLandmarks] = useState<any[]>([])
  const [isTracking, setIsTracking] = useState(false)

  // Animation frame ref
  const animationFrameRef = useRef<number | null>(null)
  // Drawing state
  const isDrawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  // One undo / redo stack per face layer, so each person's paint is separate.
  const undoStackRef = useRef<ImageData[][]>([[], []])
  const redoStackRef = useRef<ImageData[][]>([[], []])
  const [canUndo, setCanUndo] = useState(false)
  const [canUndo2, setCanUndo2] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  // Group mode (two faces), face picking and themed templates
  const [groupMode, setGroupMode] = useState(false)
  const [faces, setFaces] = useState<Landmark[][]>([])
  const [activeFace, setActiveFace] = useState<0 | 1>(0)
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [note, setNote] = useState('')

  // Read by the single draw loop, so it never has to be re-created when the
  // tracker or the active face changes.
  const facesRef = useRef<Landmark[][]>([])
  const faceLandmarksRef = useRef<Landmark[]>([])
  const activeFaceRef = useRef<0 | 1>(0)
  const groupModeRef = useRef(false)

  // Mirror the parent's camera stream into the drawer's own video element.
  useEffect(() => {
    let tries = 0
    let timer: number | undefined
    const attach = () => {
      const own = videoEl.current
      if (!own) return
      const stream = (videoRef.current?.srcObject ?? null) as MediaStream | null
      if (stream) {
        own.srcObject = stream
        void own.play().catch(() => undefined)
      } else if (tries < 150) {
        tries += 1
        timer = window.setTimeout(attach, 100)
      }
    }
    attach()
    return () => {
      if (timer) window.clearTimeout(timer)
    }
  }, [videoRef])

  // Load MediaPipe FaceLandmarker from jsDelivr CDN
  useEffect(() => {
    const video = videoEl.current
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
          numFaces: groupMode ? 2 : 1,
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

            // FaceLandmarker reports `faceLandmarks` (it used to be read as
            // `landmarks`, which is why tracking never lit up).
            const detected = result.faceLandmarks ?? []
            if (detected.length > 0) {
              setFaces(detected)
              setFaceLandmarks(detected[0])
              setIsTracking(true)
            } else {
              setFaces([])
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
  }, [videoRef, groupMode])

  // Initialize canvases
  useEffect(() => {
    // Main canvas - shows video + landmarks + paint strokes
    const mainCanvas = canvasRef.current
    if (!mainCanvas) return

    const mainCtx = mainCanvas.getContext('2d')
    if (!mainCtx) return
    ctxRef.current = mainCtx

    // The paint layers are face space, so they keep one fixed size for good;
    // the frame size belongs to the mirror alone.
    const paintCanvas = paintCanvasRef.current
    if (paintCanvas) {
      paintCanvas.width = FACE_UV
      paintCanvas.height = FACE_UV
      paintCtxRef.current = paintCanvas.getContext('2d')
    }

    // Second face layer, mounted only while group mode is on
    const paint2Canvas = paint2CanvasRef.current
    if (paint2Canvas) {
      paint2Canvas.width = FACE_UV
      paint2Canvas.height = FACE_UV
    }
    paint2CtxRef.current = paint2Canvas?.getContext('2d') ?? null
  }, [videoRef])

  // Coordinates arrive in face space, so a stroke stays on the face. The
  // brush slider is in mirror pixels; face space is wider than it is tall, so
  // the radii are converted separately and the dot still looks round.
  const drawOnPaint = useCallback(
    (x: number, y: number, layer: 0 | 1, box: Box) => {
      const paintCtx =
        layer === 1 ? paint2CtxRef.current : paintCtxRef.current
      if (!paintCtx) return

      const rect = faceRect(box)
      const radiusX = Math.max(0.6, (brushSize * FACE_UV) / rect.w)
      const radiusY = Math.max(0.6, (brushSize * FACE_UV) / rect.h)

      if (tool === 'eraser') {
        paintCtx.globalCompositeOperation = 'destination-out'
        paintCtx.beginPath()
        paintCtx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2)
        paintCtx.fill()
        paintCtx.globalCompositeOperation = 'source-over'
      } else {
        paintCtx.globalAlpha = opacity
        paintCtx.fillStyle = color
        if (tool === 'airbrush') {
          // Airbrush: draw with low opacity multiple times
          for (let i = 0; i < 5; i++) {
            paintCtx.beginPath()
            paintCtx.ellipse(
              x + (Math.random() - 0.5) * radiusX * 2,
              y + (Math.random() - 0.5) * radiusY * 2,
              radiusX * 0.5,
              radiusY * 0.5,
              0,
              0,
              Math.PI * 2
            )
            paintCtx.fill()
          }
        } else {
          paintCtx.beginPath()
          paintCtx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2)
          paintCtx.fill()
        }
        paintCtx.globalAlpha = 1
      }
    },
    [color, brushSize, opacity, tool],
  )

  // Which detected face is under a point on the canvas, if any.
  const faceAtPoint = useCallback(
    (x: number, y: number) => {
      const canvas = canvasRef.current
      if (!canvas?.width || !canvas.height) return null
      const limit = groupMode ? Math.min(2, faces.length) : 1
      for (let index = 0; index < limit; index += 1) {
        const face = faces[index]
        if (!face?.length) continue
        const box = faceBox(face, canvas.width, canvas.height)
        const dx = (x - box.cx) / box.rx
        const dy = (y - box.cy) / box.ry
        if (dx * dx + dy * dy <= 1) return index as 0 | 1
      }
      return null
    },
    [faces, groupMode],
  )

  // Pointer events so the same drawing works with a finger and a mouse.
  const handlePaintPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = e.currentTarget
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return

      const x = (e.clientX - rect.left) * (canvas.width / rect.width)
      const y = (e.clientY - rect.top) * (canvas.height / rect.height)

      // In group mode the face under the finger owns the stroke.
      const hit = faceAtPoint(x, y)
      const layer: 0 | 1 = hit ?? (groupMode ? activeFace : 0)
      if (hit !== null && hit !== activeFace) {
        setActiveFace(hit)
        setTemplateId(null)
      }
      strokeLayerRef.current = layer

      // Save current state of that layer for undo
      const ctx = layer === 1 ? paint2CtxRef.current : paintCtxRef.current
      if (ctx) {
        const stack = undoStackRef.current[layer]
        stack.push(ctx.getImageData(0, 0, FACE_UV, FACE_UV))
        if (stack.length > 40) stack.shift()
        redoStackRef.current[layer] = []
        setCanRedo(false)
        if (layer === 1) setCanUndo2(true)
        else setCanUndo(true)
      }

      // Start drawing, in the space of the face under the finger
      const box = layerBox(
        layer,
        faces,
        faceLandmarks,
        canvas.width,
        canvas.height,
      )
      const point = toFaceSpace(x, y, box)
      isDrawingRef.current = true
      lastPointRef.current = point
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Older browsers without pointer capture still fire move events.
      }

      drawOnPaint(point.x, point.y, layer, box)
    },
    [activeFace, drawOnPaint, faceAtPoint, faces, faceLandmarks, groupMode],
  )

  const handlePaintPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current) return

      const canvas = e.currentTarget
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return

      const x = (e.clientX - rect.left) * (canvas.width / rect.width)
      const y = (e.clientY - rect.top) * (canvas.height / rect.height)

      // The face box is re-read on every move, so the stroke keeps following
      // the head instead of freezing where the mirror happened to be.
      const box = layerBox(
        strokeLayerRef.current,
        faces,
        faceLandmarks,
        canvas.width,
        canvas.height,
      )
      const point = toFaceSpace(x, y, box)
      drawOnPaint(point.x, point.y, strokeLayerRef.current, box)
      lastPointRef.current = point
    },
    [drawOnPaint, faces, faceLandmarks],
  )

  const handlePaintPointerUp = useCallback(() => {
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

      // Presets land on whichever face layer is active.
      const layer: 0 | 1 = groupMode && activeFace === 1 ? 1 : 0
      const paintCtx = layer === 1 ? paint2CtxRef.current : paintCtxRef.current
      const layerCanvas =
        layer === 1 ? paint2CanvasRef.current : paintCanvasRef.current

      // Save state for undo
      if (paintCtx && layerCanvas) {
        const stack = undoStackRef.current[layer]
        stack.push(paintCtx.getImageData(0, 0, layerCanvas.width, layerCanvas.height))
        if (stack.length > 40) stack.shift()
        redoStackRef.current[layer] = []
        setCanRedo(false)
        if (layer === 1) setCanUndo2(true)
        else setCanUndo(true)
      }

      // The preset is drawn in face space, so it lands on the face and
      // travels with it instead of sitting on the frame.
      const landmarks =
        layer === 1 ? faces[1] ?? faceLandmarks : faceLandmarks
      if (!paintCtx || landmarks.length === 0) return
      const w = canvasRef.current?.width || 0
      const h = canvasRef.current?.height || 0
      if (!w || !h) return

      const uv = faceToFaceSpace(landmarks, w, h)
      const box = faceBox(uv, FACE_UV, FACE_UV)
      paintCtx.globalAlpha = preset.opacity
      paintCtx.fillStyle = preset.color

      // Blush on the cheeks (landmarks 234 and 454)
      if (preset.name === 'K-Pop Blush & Freckles') {
        for (const cheek of [uv[234], uv[454]]) {
          if (!cheek) continue
          paintCtx.beginPath()
          paintCtx.ellipse(
            cheek.x,
            cheek.y,
            box.rx * 0.24,
            box.ry * 0.17,
            0,
            0,
            Math.PI * 2,
          )
          paintCtx.fill()
        }
        // Freckles, scattered over the face only
        paintCtx.fillStyle = '#8b4513'
        paintCtx.globalAlpha = 0.55
        for (let i = 0; i < 20; i++) {
          const spot = uv[Math.floor(Math.random() * uv.length)]
          if (!spot) continue
          paintCtx.beginPath()
          paintCtx.arc(
            spot.x + (Math.random() - 0.5) * box.rx * 0.06,
            spot.y + (Math.random() - 0.5) * box.rx * 0.06,
            Math.max(1, box.rx * 0.018),
            0,
            Math.PI * 2,
          )
          paintCtx.fill()
        }
      } else if (preset.name === 'Spidey Mask') {
        // Full face mask, with the eyes left clear
        paintCtx.globalAlpha = 0.6
        paintCtx.fillStyle = preset.color
        paintCtx.beginPath()
        paintCtx.ellipse(
          box.cx,
          box.cy - box.ry * 0.1,
          box.rx,
          box.ry,
          0,
          0,
          Math.PI * 2,
        )
        paintCtx.fill()
        paintCtx.globalCompositeOperation = 'destination-out'
        for (const eye of [uv[33], uv[263]]) {
          if (!eye) continue
          paintCtx.beginPath()
          paintCtx.ellipse(
            eye.x,
            eye.y,
            box.rx * 0.24,
            box.ry * 0.16,
            0,
            0,
            Math.PI * 2,
          )
          paintCtx.fill()
        }
        paintCtx.globalCompositeOperation = 'source-over'
      } else if (preset.name === 'Gothic Clown') {
        // Black and white face paint
        paintCtx.globalAlpha = 0.8
        paintCtx.fillStyle = '#000000'
        paintCtx.beginPath()
        paintCtx.ellipse(box.cx, box.cy, box.rx, box.ry, 0, 0, Math.PI * 2)
        paintCtx.fill()
        // White areas around eyes
        paintCtx.fillStyle = '#ffffff'
        paintCtx.globalAlpha = 0.9
        for (const eye of [uv[33], uv[263]]) {
          if (!eye) continue
          paintCtx.beginPath()
          paintCtx.ellipse(
            eye.x,
            eye.y,
            box.rx * 0.36,
            box.ry * 0.26,
            0,
            0,
            Math.PI * 2,
          )
          paintCtx.fill()
        }
      } else if (preset.name === 'Blue Avatar Stripes') {
        // Vertical stripes, kept inside the face oval
        paintCtx.save()
        paintCtx.beginPath()
        paintCtx.ellipse(box.cx, box.cy, box.rx, box.ry, 0, 0, Math.PI * 2)
        paintCtx.clip()
        paintCtx.globalAlpha = 0.5
        paintCtx.fillStyle = preset.color
        const stripe = Math.max(4, box.rx * 0.16)
        for (let x = box.cx - box.rx; x < box.cx + box.rx; x += stripe * 2) {
          paintCtx.fillRect(x, box.cy - box.ry, stripe, box.ry * 2)
        }
        paintCtx.restore()
      }

      paintCtx.globalAlpha = 1
    },
    [activeFace, faces, faceLandmarks, groupMode],
  )

  // Undo / redo, per face layer
  const handleUndo = useCallback(() => {
    const layer: 0 | 1 = groupMode && activeFace === 1 ? 1 : 0
    const paintCtx = layer === 1 ? paint2CtxRef.current : paintCtxRef.current
    const canvas =
      layer === 1 ? paint2CanvasRef.current : paintCanvasRef.current
    const stack = undoStackRef.current[layer]
    if (!paintCtx || !canvas || stack.length === 0) return

    const lastState = stack.pop()
    if (!lastState) return
    redoStackRef.current[layer].push(
      paintCtx.getImageData(0, 0, canvas.width, canvas.height),
    )
    paintCtx.putImageData(lastState, 0, 0)
    if (layer === 1) setCanUndo2(stack.length > 0)
    else setCanUndo(stack.length > 0)
    setCanRedo(true)
  }, [activeFace, groupMode])

  const handleRedo = useCallback(() => {
    const layer: 0 | 1 = groupMode && activeFace === 1 ? 1 : 0
    const paintCtx = layer === 1 ? paint2CtxRef.current : paintCtxRef.current
    const canvas =
      layer === 1 ? paint2CanvasRef.current : paintCanvasRef.current
    const stack = redoStackRef.current[layer]
    if (!paintCtx || !canvas || stack.length === 0) return

    const nextState = stack.pop()
    if (!nextState) return
    undoStackRef.current[layer].push(
      paintCtx.getImageData(0, 0, canvas.width, canvas.height),
    )
    paintCtx.putImageData(nextState, 0, 0)
    if (layer === 1) setCanUndo2(true)
    else setCanUndo(true)
    setCanRedo(stack.length > 0)
  }, [activeFace, groupMode])

  // Clear the active face only
  const handleClear = useCallback(() => {
    const layer: 0 | 1 = groupMode && activeFace === 1 ? 1 : 0
    const canvas =
      layer === 1 ? paint2CanvasRef.current : paintCanvasRef.current
    const ctx = layer === 1 ? paint2CtxRef.current : paintCtxRef.current
    if (!canvas || !ctx) return

    const stack = undoStackRef.current[layer]
    stack.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    if (stack.length > 40) stack.shift()
    redoStackRef.current[layer] = []
    setCanRedo(false)
    if (layer === 1) setCanUndo2(true)
    else setCanUndo(true)

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    setTemplateId(null)
  }, [activeFace, groupMode])

  // Apply a themed stencil to the active face, clipped to that face.
  const applyTemplate = useCallback(
    (template: FaceTemplate) => {
      const layer: 0 | 1 = groupMode && activeFace === 1 ? 1 : 0
      const canvas =
        layer === 1 ? paint2CanvasRef.current : paintCanvasRef.current
      const ctx = layer === 1 ? paint2CtxRef.current : paintCtxRef.current
      const face =
        layer === 1 ? faces[1] ?? faces[0] : faceLandmarks
      if (!canvas || !ctx) return
      if (!face || face.length === 0) {
        setNote('No face in frame yet — line a face up, then tap the template again.')
        return
      }
      const frameW = canvasRef.current?.width || 0
      const frameH = canvasRef.current?.height || 0
      if (!frameW || !frameH) return

      const stack = undoStackRef.current[layer]
      stack.push(ctx.getImageData(0, 0, FACE_UV, FACE_UV))
      if (stack.length > 40) stack.shift()
      redoStackRef.current[layer] = []
      setCanRedo(false)
      if (layer === 1) setCanUndo2(true)
      else setCanUndo(true)

      // Drawn in face space: the stencil settles onto the face and then rides
      // with it, exactly like a brush stroke does.
      template.draw(ctx, faceToFaceSpace(face, frameW, frameH), FACE_UV, FACE_UV)
      setTemplateId(template.id)
      setNote(`${template.name} on face ${layer + 1}.`)
    },
    [activeFace, faceLandmarks, faces, groupMode],
  )

  // Camera, then face 1, then face 2 — the order the strip expects.
  const composeFrame = useCallback(() => {
    const video = videoEl.current
    const mirror = canvasRef.current
    const width = video?.videoWidth || mirror?.width || FACE_UV
    const height = video?.videoHeight || mirror?.height || FACE_UV
    const output = document.createElement('canvas')
    output.width = width
    output.height = height
    const outCtx = output.getContext('2d')
    if (!outCtx) return null
    if (video && video.videoWidth) {
      outCtx.drawImage(video, 0, 0, width, height)
    }
    // Each layer is mapped onto its own face here too, so the capture matches
    // the mirror frame for frame.
    const layers = groupMode
      ? [paintCanvasRef.current, paint2CanvasRef.current]
      : [paintCanvasRef.current]
    layers.forEach((layer, index) => {
      if (!layer) return
      const box = layerBox(
        index === 1 ? 1 : 0,
        faces,
        faceLandmarks,
        width,
        height,
      )
      const rect = faceRect(box)
      outCtx.drawImage(layer, rect.x, rect.y, rect.w, rect.h)
    })
    return output
  }, [faces, faceLandmarks, groupMode])

  // Handle bake and capture
  const handleBake = useCallback(() => {
    const output = composeFrame()
    if (!output) return
    onFacePainted(output.toDataURL('image/png'))
  }, [composeFrame, onFacePainted])

  const handleSave = useCallback(() => {
    const output = composeFrame()
    if (!output) return
    output.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'sideb-face-paint.png'
      link.click()
      URL.revokeObjectURL(url)
      setNote('Saved to your downloads.')
    }, 'image/png')
  }, [composeFrame])

  const handleShare = useCallback(async () => {
    const output = composeFrame()
    if (!output) return
    const blob = await new Promise<Blob | null>((resolve) => {
      output.toBlob((result) => resolve(result), 'image/png')
    })
    if (!blob) return
    const file = new File([blob], 'sideb-face-paint.png', { type: 'image/png' })
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean
    }
    if (!nav.share || (nav.canShare && !nav.canShare({ files: [file] }))) {
      setNote('Sharing is not available here — use Save PNG.')
      return
    }
    try {
      await nav.share({ files: [file] })
    } catch {
      setNote('Share cancelled.')
    }
  }, [composeFrame])

  // One draw loop for the whole mirror: video, landmarks, both paint layers
  // and the face-picker outlines. There used to be a second loop that
  // composited the first layer only, so face 2's paint flickered against it.
  useEffect(() => {
    facesRef.current = faces
    faceLandmarksRef.current = faceLandmarks
    activeFaceRef.current = activeFace
    groupModeRef.current = groupMode
  })

  useEffect(() => {
    let raf: number | null = null
    let retry: number | undefined
    let stopped = false

    // Resizing a canvas clears its bitmap, so the dimensions only change when
    // the camera itself changes size; otherwise paint is wiped mid-stroke.
    const matchVideoSize = (
      canvas: HTMLCanvasElement,
      width: number,
      height: number,
    ) => {
      if (canvas.width === width && canvas.height === height) return
      canvas.width = width
      canvas.height = height
    }

    const drawFrame = () => {
      const mainCanvas = canvasRef.current
      const mainCtx = ctxRef.current
      const video = videoEl.current
      if (!mainCanvas || !mainCtx || !video || !video.videoWidth) return

      const width = video.videoWidth
      const height = video.videoHeight
      matchVideoSize(mainCanvas, width, height)
      // The stroke surface is resized to the frame once; it only takes input
      // and is never drawn into, so paint and picture cannot drift apart.
      if (overlayRef.current) matchVideoSize(overlayRef.current, width, height)

      // The camera frame sits underneath everything.
      mainCtx.drawImage(video, 0, 0, width, height)

      if (faceLandmarksRef.current.length > 0) {
        mainCtx.fillStyle = '#00ff00'
        mainCtx.globalAlpha = 0.5
        faceLandmarksRef.current.forEach((lm: { x: number; y: number }) => {
          mainCtx.beginPath()
          mainCtx.arc(lm.x * width, lm.y * height, 2, 0, Math.PI * 2)
          mainCtx.fill()
        })
        mainCtx.globalAlpha = 1
      }

      // Every paint layer, once per frame, mapped from face space onto the
      // face it belongs to. That is what keeps a stroke on the cheek while the
      // head moves, and it is the only place a layer is composited.
      mainCtx.globalAlpha = 1
      mainCtx.globalCompositeOperation = 'source-over'
      const faces = facesRef.current
      ;[paintCanvasRef.current, paint2CanvasRef.current].forEach(
        (layer, index) => {
          if (!layer) return
          const box = layerBox(
            index === 1 ? 1 : 0,
            faces,
            faceLandmarksRef.current,
            width,
            height,
          )
          const rect = faceRect(box)
          mainCtx.drawImage(layer, rect.x, rect.y, rect.w, rect.h)
        },
      )
      if (!groupModeRef.current || faces.length < 2) return

      // Face picker outlines: which face is taking the next stroke
      faces.slice(0, 2).forEach((face, index) => {
        const box = faceBox(face, width, height)
        const active = index === activeFaceRef.current
        mainCtx.save()
        mainCtx.setLineDash([9, 7])
        mainCtx.lineWidth = Math.max(2, width * 0.004)
        mainCtx.strokeStyle = active
          ? 'rgba(255, 138, 61, 0.95)'
          : 'rgba(255, 255, 255, 0.5)'
        mainCtx.beginPath()
        mainCtx.ellipse(box.cx, box.cy, box.rx * 1.12, box.ry * 1.1, 0, 0, Math.PI * 2)
        mainCtx.stroke()
        mainCtx.setLineDash([])
        mainCtx.fillStyle = active
          ? 'rgba(255, 138, 61, 0.95)'
          : 'rgba(0, 0, 0, 0.55)'
        mainCtx.font = `${Math.round(width * 0.05)}px sans-serif`
        mainCtx.fillText(
          String(index + 1),
          box.cx - box.rx * 0.98,
          box.cy - box.ry * 1.12,
        )
        mainCtx.restore()
      })
    }

    // A single rAF chain. The old pair scheduled each other on every frame,
    // so the pending callbacks doubled frame after frame.
    const loop = () => {
      if (stopped) return
      drawFrame()
      raf = requestAnimationFrame(loop)
    }

    const begin = () => {
      if (stopped) return
      // The camera can still be starting up: wait for its first frame.
      if (!videoEl.current?.videoWidth) {
        retry = window.setTimeout(begin, 120)
        return
      }
      loop()
    }

    begin()

    return () => {
      stopped = true
      if (retry) window.clearTimeout(retry)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  const canUndoActive = groupMode && activeFace === 1 ? canUndo2 : canUndo

  // Portalled to <body>: the drawer is a fixed full-screen overlay, and inside
  // the live stage it was clipped to the camera card and could not scroll.
  return createPortal(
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
            ref={videoEl}
            autoPlay
            muted
            playsInline
            className="face-paint-video"
          />
          <p>Face Paint AR Mirror</p>
        </div>
        <div className="face-paint-template">
          {/* The mirror and the stroke surface share one box, so a finger
              lands on the face it is painting. */}
          <div className="face-paint-stage">
            {/* Main canvas - shows video + landmarks + paint strokes */}
            <canvas ref={canvasRef} className="face-paint-main-canvas" />
            {/* Stroke surface - takes the pointer, draws nothing itself */}
            <canvas
              ref={overlayRef}
              className="face-paint-paint-canvas"
              onPointerDown={handlePaintPointerDown}
              onPointerMove={handlePaintPointerMove}
              onPointerUp={handlePaintPointerUp}
              onPointerLeave={handlePaintPointerUp}
              onPointerCancel={handlePaintPointerUp}
            />
          </div>
          {/* Face-space layers: mapped onto each face every frame */}
          <canvas
            ref={paintCanvasRef}
            className="face-paint-layer"
            width={FACE_UV}
            height={FACE_UV}
            hidden
          />
          {/* Second face layer, mounted only while group mode is on */}
          {groupMode && (
            <canvas
              ref={(node) => {
                // Mounted on demand, so its context is grabbed here rather
                // than in the one-off init effect above.
                paint2CanvasRef.current = node
                paint2CtxRef.current = node?.getContext('2d') ?? null
              }}
              className="face-paint-layer"
              width={FACE_UV}
              height={FACE_UV}
              hidden
            />
          )}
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
          {canUndoActive && (
            <button className="tool-btn" onClick={handleUndo}>
              Undo
            </button>
          )}
          {canRedo && (
            <button className="tool-btn" onClick={handleRedo}>
              Redo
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

        <div className="face-paint-group">
          <h3>Group Mode</h3>
          <label className="face-group-toggle">
            <input
              type="checkbox"
              checked={groupMode}
              onChange={(e) => {
                const on = e.target.checked
                setGroupMode(on)
                setActiveFace(0)
                setTemplateId(null)
                setNote('')
                if (!on) {
                  // Turning group mode off returns to the single-face flow
                  // and drops the second layer with it.
                  const canvas = paint2CanvasRef.current
                  const ctx = paint2CtxRef.current
                  if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
                  undoStackRef.current[1] = []
                  redoStackRef.current[1] = []
                  setCanUndo2(false)
                }
              }}
            />
            <span>Paint two faces</span>
          </label>
          {groupMode && (
            <div className="face-group-body">
              <div className="face-chip-row">
                <button
                  type="button"
                  className={`face-chip ${activeFace === 0 ? 'active' : ''}`}
                  onClick={() => {
                    setActiveFace(0)
                    setTemplateId(null)
                  }}
                  aria-pressed={activeFace === 0}
                >
                  Face 1 {faces[0] ? '· seen' : '· waiting'}
                </button>
                <button
                  type="button"
                  className={`face-chip ${activeFace === 1 ? 'active' : ''}`}
                  onClick={() => {
                    setActiveFace(1)
                    setTemplateId(null)
                  }}
                  aria-pressed={activeFace === 1}
                >
                  Face 2 {faces[1] ? '· seen' : '· waiting'}
                </button>
              </div>
              <p className="face-group-note">
                {faces.length > 1
                  ? `Painting face ${activeFace + 1}. Tap the other face to switch.`
                  : 'Bring a second face into frame for face 2.'}
              </p>
            </div>
          )}
        </div>

        <div className="face-paint-templates">
          <h3>Themed Templates</h3>
          <div className="template-group">
            <span className="template-group-label">Christmas</span>
            <div className="template-row">
              {TEMPLATES.filter((t) => t.group === 'Christmas').map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={`template-btn ${templateId === template.id ? 'active' : ''}`}
                  onClick={() => applyTemplate(template)}
                >
                  {template.name}
                </button>
              ))}
            </div>
          </div>
          <div className="template-group">
            <span className="template-group-label">Superhero</span>
            <div className="template-row">
              {TEMPLATES.filter((t) => t.group === 'Superhero').map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={`template-btn ${templateId === template.id ? 'active' : ''}`}
                  onClick={() => applyTemplate(template)}
                >
                  {template.name}
                </button>
              ))}
            </div>
          </div>
          <p className="face-paint-note">
            Templates land on {groupMode ? `face ${activeFace + 1}` : 'the face'} and stay inside the face oval.
          </p>
          {note && (
            <p className="face-paint-note" role="status">
              {note}
            </p>
          )}
        </div>

        <div style={{ marginTop: '20px' }}>
          <button className="cta large" onClick={handleBake}>
            Bake & Capture
          </button>
        </div>

        <div className="face-paint-actions">
          <button className="tool-btn" onClick={handleSave}>
            Save PNG
          </button>
          <button className="tool-btn" onClick={() => void handleShare()}>
            Share
          </button>
        </div>

        <div style={{ marginTop: '10px', fontSize: '12px', color: '#888' }}>
          {isTracking ? 'Face tracking active' : 'Face tracking inactive'}
          {groupMode && ` · ${Math.min(faces.length, 2)} face(s) in frame`}
        </div>
      </div>
    </div>,
    document.body,
  )
}