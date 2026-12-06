import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string'
import { isBooth } from '../../shared/session'
import type { Booth } from '../../shared/types'

/**
 * Compress one captured pose down to a 480px-wide `image/webp` (quality 0.65)
 * so the whole 2-cities payload fits in a share link (~25–35 KB per frame).
 * If webp is unsupported (Safari can silently return PNG) or the re-encode
 * comes out larger than the source, the original is kept.
 */
export function compressPoseForLink(src: string): Promise<string> {
  if (!src) return Promise.resolve(src)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const width = Math.min(480, img.width || 480)
        const height = Math.max(
          1,
          Math.round(((img.height || width) / (img.width || width)) * width),
        )
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const g = canvas.getContext('2d')
        if (!g) {
          resolve(src)
          return
        }
        g.drawImage(img, 0, 0, width, height)
        const webp = canvas.toDataURL('image/webp', 0.65)
        resolve(webp.length < src.length ? webp : src)
      } catch {
        resolve(src)
      }
    }
    img.onerror = () => resolve(src)
    img.src = src
  })
}

export function compressPosesForLink(poses: string[]): Promise<string[]> {
  return Promise.all(poses.slice(0, 4).map(compressPoseForLink))
}

export const encodeCoopBooth = (booth: Booth) =>
  compressToEncodedURIComponent(JSON.stringify(booth))

export function decodeCoopBooth(value: string): Booth | null {
  try {
    const json = decompressFromEncodedURIComponent(value)
    if (!json) return null
    const parsed = JSON.parse(json) as unknown
    return isBooth(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** The stateless share link: a query parameter on the root URL, never a 404. */
export const coopLink = (booth: Booth) =>
  `${location.origin}/?coop=${encodeCoopBooth(booth)}`

/** Read Person A's booth back from `?coop=` on page load. */
export function readCoopParam(): Booth | null {
  try {
    const params = new URLSearchParams(location.search)
    const data = params.get('coop')
    return data ? decodeCoopBooth(data) : null
  } catch {
    return null
  }
}

export const hasCoopParam = () => {
  try {
    return new URLSearchParams(location.search).has('coop')
  } catch {
    return false
  }
}
