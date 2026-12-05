import type { VercelRequest, VercelResponse } from '../_types'
import { SEARCH_CATALOG } from '../../src/shared/search-catalog'
import type { Track } from '../../src/shared/types'

// Core curated iTunes track IDs that form the default playlist
const CURATED_IDS: number[] = [
  1589899795, 1502319171, 1499378607, 1499386369, 1505683980,
  1563812775, 1603164239, 1499386363, 1440872304, 1537486846, 1450334169,
  1440852687, 1440843916, 1440852549, 1725913689, 1538003843, 1532788352,
  1714502827, 1727526894, 1560735480, 1582277652, 1736995100, 1450695739,
  1584262469, 1564531181, 1657869393, 1658650499, 1239977724, 1486465101,
  1577637152, 1573475837, 1739451025, 1699832214, 1615585008, 1615585006,
  1674691586, 1649434293, 1468058171, 1440933520, 1477880561, 1477887415,
  1445949267, 1506661712, 1674217008, 1574968888, 1373506303, 1481418646,
  1440843848, 1440892573, 1441154437, 1440896009, 201274644, 296016893, 296016899,
  1544491998, 1544491233, 1193701392, 1193701400, 943946671, 573962555,
  1122782283, 1122773680, 1440729860, 6781024437, 1440783625, 1679849823, 270425151,
  1440826312, 284741737, 1779781782, 1440812085, 1146195714, 1440766128, 1799080776,
  1406109863, 1440841730, 1406109901, 1421658123, 1440882165, 1440903439, 1440781847,
  1440910489, 1440956801, 1368105797, 1468166326, 1510818269, 1634655870, 1264527,
  1769721513, 298575248, 1301495398, 840431935, 190175231, 1746833079, 269573364, 83445997,
  1469575900, 202272624, 1774799818, 1536682703
]

// Map a SEARCH_CATALOG entry to a Track-compatible object
const toTrack = (entry: { id: number; title: string; artist: string; album: string; art: string; p: string; d: number }): Track => ({
  id: `itunes-${entry.id}`,
  title: entry.title.slice(0, 120),
  artist: entry.artist.slice(0, 120),
  album: (entry.album ?? '').slice(0, 120),
  artworkUrl: entry.art ?? '',
  previewUrl: entry.p ?? '',
  duration: Math.round(entry.d ?? 0),
  syncedLyrics: '',
})

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  // Use bundled catalog tracks since live iTunes lookup is not available
  // without API keys/env. This ensures the music shelf always has content.
  const tracks: Track[] = CURATED_IDS
    .map(id => {
      const entry = SEARCH_CATALOG.find((e) => e.id === id)
      return entry ? toTrack(entry) : null
    })
    .filter((t): t is Track => t !== null)

  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800')
  res.status(200).json({ tracks })
}