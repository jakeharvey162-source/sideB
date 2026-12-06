import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string'
import { isBooth } from './session.js'
import type { Booth } from './types.js'

/** Keep the generated URL under a size messaging apps can carry. */
export const WHATSAPP_SAFE_LENGTH = 60_000
export const COOP_URL_TARGET = 55_000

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
