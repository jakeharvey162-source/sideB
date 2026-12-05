const load = (source: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    if (!source) return resolve(null)
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = source
  })

/**
 * Resize to at most 640px wide and encode as WebP so each shared frame stays
 * well under 60 KB. Falls back to JPEG only where WebP encoding is missing.
 */
export async function compressFrame(
  source: string,
  maxWidth = 640,
  quality = 0.72,
): Promise<string> {
  const image = await load(source)
  if (!image) return source
  const scale = Math.min(1, maxWidth / image.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const g = canvas.getContext('2d')
  if (!g) return source
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, canvas.width, canvas.height)

  let q = quality
  let encoded = canvas.toDataURL('image/webp', q)
  while (encoded.length > 60_000 && q > 0.4) {
    q -= 0.08
    encoded = canvas.toDataURL('image/webp', q)
  }
  if (!encoded.startsWith('data:image/webp'))
    encoded = canvas.toDataURL('image/jpeg', 0.8)
  return encoded
}

/**
 * Bake a filter straight into the canvas pixel data so a captured frame keeps
 * the exact look the camera preview showed. `ctx.filter` is set before drawing
 * the frame; when `grain` is on a subtle procedural grain is mixed in so the
 * two filmy looks (90s Warm Film, Seoul B&W) read as printed film, not a
 * digital post-process.
 */
export function bakeFrame(
  video: HTMLVideoElement,
  filter: string,
  grain: boolean,
  width = 600,
  height = 800,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  g.save()
  g.translate(width, 0)
  g.scale(-1, 1)
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight)
  const w = video.videoWidth * scale
  const h = video.videoHeight * scale
  g.filter = filter
  g.drawImage(video, (width - w) / 2, (height - h) / 2, w, h)
  g.restore()
  if (grain) applyGrain(g, width, height)
  return canvas.toDataURL('image/jpeg', 0.76)
}

/**
 * Subtle procedural film grain. Drawn as a sparse 1px noise pass on top of the
 * baked frame; it varies per shot, like film.
 */
function applyGrain(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const count = Math.min(6000, Math.round((width * height) / 900))
  for (let i = 0; i < count; i++) {
    const dark = (Math.random() * 2 | 0) === 0
    g.fillStyle = dark ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.12)'
    g.fillRect(Math.random() * width, Math.random() * height, 1.1, 1.1)
  }
}
