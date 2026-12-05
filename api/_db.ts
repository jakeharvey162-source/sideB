import { Pool } from 'pg'
import type { Booth } from '../src/shared/types'

type Env = Record<string, string | undefined>

const env = (): Env =>
  (globalThis as { process?: { env?: Env } }).process?.env ?? {}

// Serverless functions keep their module scope warm between invocations, so a
// single Pool is shared per server process instead of one per request.
type PoolScope = typeof globalThis & { __sidebPgPool?: Pool }
const scope = globalThis as PoolScope

export const pgConfigured = (): boolean => Boolean(env().DATABASE_URL)

export function pool(): Pool | null {
  const url = env().DATABASE_URL
  if (!url) return null
  if (!scope.__sidebPgPool) {
    scope.__sidebPgPool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 30_000,
    })
  }
  return scope.__sidebPgPool
}

type BoothRow = { data: Booth | string }

const parse = (row: BoothRow | undefined): Booth | null => {
  if (!row) return null
  if (typeof row.data !== 'string') return row.data
  try {
    return JSON.parse(row.data) as Booth
  } catch {
    return null
  }
}

/** Reads one co-op booth by its share id. */
export async function readBooth(id: string): Promise<Booth | null> {
  const db = pool()
  if (!db) return null
  const { rows } = await db.query<BoothRow>(
    'SELECT data FROM booth_sessions WHERE id = $1',
    [id],
  )
  return parse(rows[0])
}

/** Saves a freshly created co-op booth. */
export async function createBooth(booth: Booth): Promise<boolean> {
  const db = pool()
  if (!db) return false
  const result = await db.query(
    `INSERT INTO booth_sessions (id, data, created_at, updated_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [booth.id, JSON.stringify(booth), booth.createdAt, booth.updatedAt],
  )
  return result.rowCount === 1
}

/** Stores the second photographer's half of an existing booth. */
export async function writeBooth(booth: Booth): Promise<boolean> {
  const db = pool()
  if (!db) return false
  const result = await db.query(
    'UPDATE booth_sessions SET data = $1, updated_at = $2 WHERE id = $3',
    [JSON.stringify(booth), booth.updatedAt, booth.id],
  )
  return result.rowCount === 1
}

/** Lets scripts exit cleanly once their queries are done. */
export async function closePool(): Promise<void> {
  const db = scope.__sidebPgPool
  if (!db) return
  scope.__sidebPgPool = undefined
  await db.end()
}
