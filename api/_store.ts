import type { Booth } from '../src/shared/types.js'
import { SESSION_TTL_SECONDS } from '../src/shared/session.js'
import type { VercelRequest } from './_types.js'

type Env = Record<string, string | undefined>

const env = (): Env =>
  (globalThis as { process?: { env?: Env } }).process?.env ?? {}

export type Store = { url: string; token: string }

export function kv(): Store | null {
  const { KV_REST_API_URL, KV_REST_API_TOKEN } = env()
  if (!KV_REST_API_URL || !KV_REST_API_TOKEN) return null
  return {
    url: KV_REST_API_URL.replace(/\/+$/, ''),
    token: KV_REST_API_TOKEN,
  }
}

const key = (id: string) => `sideb:session:${id}`

async function call(
  store: Store,
  path: string,
  init?: { method?: string; body?: string },
): Promise<{ result?: unknown } | null> {
  try {
    const response = await fetch(`${store.url}${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${store.token}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body,
    })
    if (!response.ok) return null
    return (await response.json()) as { result?: unknown }
  } catch {
    return null
  }
}

export async function getSession(
  store: Store,
  id: string,
): Promise<Booth | null> {
  const data = await call(store, `/get/${encodeURIComponent(key(id))}`)
  if (typeof data?.result !== 'string') return null
  try {
    return JSON.parse(data.result) as Booth
  } catch {
    return null
  }
}

export async function setSession(
  store: Store,
  booth: Booth,
): Promise<boolean> {
  return Boolean(
    await call(store, `/set/${encodeURIComponent(key(booth.id))}?EX=${SESSION_TTL_SECONDS}`, {
      method: 'POST',
      body: JSON.stringify(booth),
    }),
  )
}

export function header(req: VercelRequest, name: string): string {
  const value = req.headers[name] ?? req.headers[name.toLowerCase()]
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

/** Browsers send Origin on mutations; a foreign site cannot forge the host. */
export function sameOrigin(req: VercelRequest): boolean {
  const origin = header(req, 'origin')
  if (!origin) return false
  const host = (header(req, 'x-forwarded-host') || header(req, 'host'))
    .split(',')[0]
    .trim()
    .toLowerCase()
  try {
    return new URL(origin).host.toLowerCase() === host
  } catch {
    return false
  }
}

export function bodyOf(req: VercelRequest): Record<string, unknown> | null {
  const raw = req.body
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  if (typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}
