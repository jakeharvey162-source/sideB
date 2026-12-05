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
