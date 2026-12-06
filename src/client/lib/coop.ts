import {
  COOP_URL_TARGET,
  decodeCoopBooth,
  encodeCoopBooth,
} from '../../shared/coop'
import type { Booth } from '../../shared/types'

export {
  COOP_URL_TARGET,
  decodeCoopBooth,
  encodeCoopBooth,
  WHATSAPP_SAFE_LENGTH,
} from '../../shared/coop'

/**
 * Compress one captured pose down to a 480px-wide `image/webp` so the whole
 * 2-cities payload fits in a share link. The quality starts at 0.65 and is
 * stepped down by `buildCoopLink` when the URL needs to get smaller. If webp
 * is unsupported (Safari can silently return PNG) or the re-encode comes out
 * larger than the source, the original is kept.
 */
export function compressPoseForLink(
  src: string,
  quality = 0.65,
): Promise<string> {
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
        const webp = canvas.toDataURL('image/webp', quality)
        resolve(webp.length < src.length ? webp : src)
      } catch {
        resolve(src)
      }
    }
    img.onerror = () => resolve(src)
    img.src = src
  })
}

export function compressPosesForLink(
  poses: string[],
  quality = 0.65,
): Promise<string[]> {
  return Promise.all(
    poses.slice(0, 4).map((pose) => compressPoseForLink(pose, quality)),
  )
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

const LINK_QUALITIES = [0.65, 0.55, 0.45, 0.35, 0.28]

/**
 * Build a co-op link from the source photos, stepping the 480px webp quality
 * down until the URL fits COOP_URL_TARGET (or the quality floor is reached).
 * Returns the booth that matches the link that was actually produced.
 */
export async function buildCoopLink(
  booth: Booth,
  source: { posesA?: string[]; posesB?: string[] },
  target = COOP_URL_TARGET,
): Promise<{ booth: Booth; link: string }> {
  let bestBooth = booth
  let bestLink = coopLink(booth)
  for (const quality of LINK_QUALITIES) {
    const posesA = source.posesA
      ? await compressPosesForLink(source.posesA, quality)
      : booth.posesA
    const posesB = source.posesB
      ? await compressPosesForLink(source.posesB, quality)
      : booth.posesB
    const candidate: Booth = { ...booth, posesA, posesB }
    const link = coopLink(candidate)
    bestBooth = candidate
    bestLink = link
    if (link.length <= target) break
  }
  return { booth: bestBooth, link: bestLink }
}
