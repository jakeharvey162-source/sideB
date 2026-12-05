import type { Booth } from '../src/shared/types'
import { createBooth, pgConfigured, readBooth, writeBooth } from './_db'
import { getSession, kv, setSession } from './_store'

// Prisma Postgres is the session store whenever DATABASE_URL is set; the KV
// tier stays as the zero-config fallback, and the client still has the
// compressed-link fallback when neither is configured.
export const sessionsAvailable = (): boolean =>
  pgConfigured() || Boolean(kv())

export async function loadSession(id: string): Promise<Booth | null> {
  if (pgConfigured()) {
    try {
      return await readBooth(id)
    } catch (error) {
      console.error('booth_sessions read failed', error)
      return null
    }
  }
  const store = kv()
  return store ? getSession(store, id) : null
}

export async function insertSession(booth: Booth): Promise<boolean> {
  if (pgConfigured()) {
    try {
      return await createBooth(booth)
    } catch (error) {
      console.error('booth_sessions insert failed', error)
      return false
    }
  }
  const store = kv()
  return store ? setSession(store, booth) : false
}

export async function saveSession(booth: Booth): Promise<boolean> {
  if (pgConfigured()) {
    try {
      return await writeBooth(booth)
    } catch (error) {
      console.error('booth_sessions update failed', error)
      return false
    }
  }
  const store = kv()
  return store ? setSession(store, booth) : false
}
