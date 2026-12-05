export type LyricLine = { at: number; text: string }

/**
 * Parse LRCLIB `syncedLyrics` into timestamped lines. Handles the common
 * `[mm:ss.xx]` and `[mm:ss.xxx]` stamps, plus several stamps on one line.
 */
export function parseLrc(source: string | null | undefined): LyricLine[] {
  if (!source) return []
  const lines: LyricLine[] = []
  for (const raw of source.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)]
    if (!stamps.length) continue
    const text = raw.replace(/\[[^\]]*\]/g, '').trim()
    if (!text) continue
    for (const stamp of stamps) {
      const fraction = stamp[3] ? Number(stamp[3].padEnd(3, '0')) / 1000 : 0
      lines.push({
        at: Number(stamp[1]) * 60 + Number(stamp[2]) + fraction,
        text,
      })
    }
  }
  return lines.sort((a, b) => a.at - b.at)
}

export function activeLyricIndex(lines: LyricLine[], position: number): number {
  let index = 0
  for (let i = 0; i < lines.length; i++) {
    if (position >= lines[i].at) index = i
    else break
  }
  return index
}

/** The line to print on a collectible album strip. */
export function stripLyric(lines: LyricLine[], fallback = ''): string {
  const chosen = lines.find((line) => line.text.length > 12) ?? lines[0]
  return (chosen?.text ?? fallback).slice(0, 90)
}
