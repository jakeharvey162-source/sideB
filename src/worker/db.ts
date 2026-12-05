import type { Booth } from '../shared/types'

const schema = [
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_created ON sessions(created_at DESC)`,
]

const ready = new WeakMap<D1Database, Promise<void>>()
export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = db
      .batch(schema.map((sql) => db.prepare(sql)))
      .then(() => undefined)
      .catch((error) => {
        ready.delete(db)
        throw error
      })
    ready.set(db, pending)
  }
  return pending
}

type BoothRow = { data: string }
export async function readBooth(
  db: D1Database,
  id: string,
): Promise<Booth | null> {
  const row = await db
    .prepare('SELECT data FROM sessions WHERE id = ?')
    .bind(id)
    .first<BoothRow>()
  if (!row) return null
  try {
    return JSON.parse(row.data) as Booth
  } catch {
    return null
  }
}
