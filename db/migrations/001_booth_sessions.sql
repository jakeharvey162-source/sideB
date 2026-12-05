-- Co-op booth sessions (2 Cities mode) shared by both photographers.
CREATE TABLE IF NOT EXISTS booth_sessions (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS booth_sessions_updated
  ON booth_sessions (updated_at DESC);
