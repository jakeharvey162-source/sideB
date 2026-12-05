import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string'
import { isBooth } from '../../shared/session'
import type { Booth } from '../../shared/types'

export const encodeBooth = (booth: Booth) =>
  compressToEncodedURIComponent(JSON.stringify(booth))

export function decodeBooth(value: string): Booth | null {
  try {
    const json = decompressFromEncodedURIComponent(value)
    if (!json) return null
    const parsed = JSON.parse(json) as unknown
    return isBooth(parsed) ? parsed : null
  } catch {
    return null
  }
}

export const serverLink = (id: string) =>
  `${location.origin}/session/${id}`

export const statelessLink = (booth: Booth) =>
  `${location.origin}/session/live#data=${encodeBooth(booth)}`

export function readHashBooth(): Booth | null {
  const hash = location.hash.replace(/^#/, '')
  if (!hash) return null
  const params = new URLSearchParams(hash)
  const data = params.get('data')
  return data ? decodeBooth(data) : null
}
