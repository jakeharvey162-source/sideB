# SideB

**4 poses · 1 song · 2 cities.** A four-pose digital photobooth for solo
strips or a shared 2×4 co-op strip across two cities. Real song previews and
synced lyrics, a spinning album-art CD, filters, lace and classic borders, a
3D dispenser, and PNG / 9:16 wallpaper downloads.

Built with Vite, React, Hono and `lz-string`. No paid APIs and no API keys.

## Run it

```sh
bun install
bun run dev      # http://localhost:5173, binds 0.0.0.0 for previews
bun test         # session API against a real local D1 via Miniflare
bun run typecheck
bun run build
```

Everything works without a webcam: the permission panel offers a demo booth
with illustrated sample portraits.

## The music engine

- **Trending Now** and **search** come from Apple's public iTunes endpoints
  through our own backend (`/api/music/trending`, `/api/music/search`), so the
  browser never hits a CORS wall.
- **Preview 5s** streams the real 30-second `previewUrl`; **Select track**
  makes it the booth song. **Upload MP3** uses a local file as a fallback.
- **Synced lyrics** are fetched from [LRCLIB](https://lrclib.net) when a track
  is selected. `[mm:ss.xx]` stamps are parsed and the active line is shown with
  the next line dimmed beneath it. Songs without lyrics show the album credit
  and a live visualizer instead.
- **Solo album collector strip** stamps a mini album footer onto the print:
  cover art, track title, artist, a lyric line, city and date.
- **Co-op song sync**: the host's track (title, artist, cover, preview URL and
  LRC lyrics) is stored in the session, so the guest automatically shoots to
  the exact same 30-second song.

Artwork and audio are served by Apple with `Access-Control-Allow-Origin: *`,
which keeps the canvas exports untainted.

## Sharing and storage

Host creates the left four frames, then **Send the Link** produces
`/session/[id]`. The other person opens it, shoots the right four with a ghost
alignment guide, and the full 2×4 strip develops on their side.

Two storage tiers are supported automatically:

1. **Database (preferred).** On Cloudflare Sites, D1 (`DB` binding). On Vercel,
   Upstash Redis / Vercel KV via `KV_REST_API_URL` + `KV_REST_API_TOKEN`, with
   a 48-hour TTL. Sessions API: `POST /api/sessions`, `GET /api/sessions/:id`,
   `PUT /api/sessions/:id` (right half, locked after the first save).
2. **Zero-config fallback.** If no database is configured — or the API is not
   deployed — the app shares `/session/live#data=…`, an `lz-string` compressed
   payload of the whole booth. Nothing is written to disk and no environment
   variables are needed.

Captured frames are resized to at most 640 px wide and encoded as WebP
(quality ~0.72, iterated down until each is under 60 KB) before they are
shared, so a four-photo payload stays far below serverless body limits.

## Deploy to Vercel

`vercel.json` already contains the SPA rewrites and build settings, and every
API route exists as a standalone serverless function — no `app.listen()`.

1. Push this repository to GitHub.
2. In Vercel: **Add New → Project → Import** the repository.
3. Build settings are read from `vercel.json`. If the dashboard asks:
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Output directory: `dist/client`
   - Install command: `npm install`
4. Deploy. `/`, `/booth` and `/session/:id` all resolve through the rewrite, so
   refreshes never 404.

### Optional: persistent co-op sessions

Without environment variables co-op links work everywhere using the compressed
`/session/live#data=…` link. To store sessions centrally instead (shorter
links, survives very large strips), add a Redis database:

| Variable | Value |
| --- | --- |
| `KV_REST_API_URL` | Upstash REST URL (Vercel KV provides this) |
| `KV_REST_API_TOKEN` | Upstash REST token |

Redeploy after adding them. No other configuration is required; the client
detects the database automatically and falls back to compressed links when it
is absent. Sessions expire after 48 hours.

`api/music/*` proxies are stateless and need no configuration. The functions
set `Cache-Control` so Vercel's CDN serves repeat searches without hitting
iTunes, and sessions are always `no-store`.

## Deploy to Cloudflare Sites

Build first (`bun run build`), then publish `deploy.json` with a Sites D1
database bound as `DB`. No secrets are needed; share links are the only access
path and there are no user accounts.

## Routes

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Health check |
| `/api/music/trending` | GET | Apple top-songs shelf |
| `/api/music/search?q=` | GET | iTunes song search |
| `/api/music/lyrics?title=&artist=&album=&duration=` | GET | LRCLIB synced lyrics |
| `/api/sessions` | POST | Create a co-op session |
| `/api/sessions/:id` | GET | Load a session |
| `/api/sessions/:id` | PUT | Save the right half |

## Source map

- `src/client/components/Landing.tsx` — hero, booth modes, themes, layouts.
- `src/client/components/MusicPicker.tsx` — search, trending shelf, previews,
  MP3 upload.
- `src/client/components/Capture.tsx` — front camera, mirroring, countdown,
  shutter, flash, ghost alignment.
- `src/client/components/Studio.tsx` — retakes, filters, frames, date/city.
- `src/client/components/Result.tsx` — dispenser, downloads, share screen.
- `src/client/components/bits.tsx` — CD, lyrics, strip canvas, toasts.
- `src/client/lib/audio.ts` — real audio playback, 5-second previews, shutter.
- `src/client/lib/strip.ts` — canvas renderer: preview, print, wallpaper.
- `src/client/lib/session.ts` — compressed stateless links.
- `src/shared/*` — session validation, iTunes/LRCLIB helpers, LRC parsing.
- `src/worker/*` — Cloudflare Hono app and D1 reads.
- `api/*` — Vercel serverless functions with the same contract.
