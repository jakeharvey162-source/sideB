// Applies db/migrations/*.sql in name order against DATABASE_URL.
// Usage: node --env-file=.env scripts/db-migrate.mjs
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import pg from 'pg'

const { Client } = pg
const dir = fileURLToPath(new URL('../db/migrations/', import.meta.url))
const url = process.env.DATABASE_URL

if (!url) {
  console.error(
    'DATABASE_URL is not set. Run: node --env-file=.env scripts/db-migrate.mjs',
  )
  process.exit(1)
}

const client = new Client({ connectionString: url })
await client.connect()
try {
  await client.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at BIGINT NOT NULL)',
  )
  const files = (await readdir(dir))
    .filter((file) => file.endsWith('.sql'))
    .sort()
  const { rows } = await client.query('SELECT name FROM schema_migrations')
  const applied = new Set(rows.map((row) => row.name))

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`skip ${file}`)
      continue
    }
    const sql = await readFile(path.join(dir, file), 'utf8')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query(
        'INSERT INTO schema_migrations (name, applied_at) VALUES ($1, $2)',
        [file, Date.now()],
      )
      await client.query('COMMIT')
      console.log(`applied ${file}`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    }
  }
} finally {
  await client.end()
}
