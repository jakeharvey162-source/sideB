import { ADDED_ARTIST_IDS, ADDED_ARTIST_LANES } from './catalog-additions.js'
import { lookupTracks, searchTracks } from './itunes.js'
import { SEARCH_CATALOG } from './search-catalog.js'
import type { Track } from './types.js'

/**
 * Lanes group the same songs the way a booth player sorts them. Every artist
 * name is resolved to real iTunes IDs (checked live before shipping), so a lane
 * or an artist line-up can never show a blank or fake card.
 */
export type LaneId = 'pop' | 'afrobeats' | 'hip-hop' | 'kpop' | 'latin' | 'indie' | 'vintage'

export const LANE_ORDER: LaneId[] = [
  'pop',
  'afrobeats',
  'hip-hop',
  'kpop',
  'latin',
  'indie',
  'vintage',
]

export const LANE_LABELS: Record<LaneId, string> = {
  pop: 'Pop',
  afrobeats: 'Afrobeats',
  'hip-hop': 'Hip-hop',
  kpop: 'K-pop',
  latin: 'Latin',
  indie: 'Indie',
  vintage: 'Vintage',
}

/**
 * Verified iTunes track IDs per artist — real songs with artwork and a
 * 30-second preview. These are the artist line-ups; the picker still prefers a
 * live lookup so artwork/previews stay current.
 */
const BASE_ARTIST_TRACK_IDS: Record<string, number[]> = {
  'Drake': [1406109863, 1440841730],
  'The Weeknd': [1499378607, 1505683980],
  'Ariana Grande': [1440843937, 1553953912],
  'Doja Cat': [1486465101, 1573475837],
  'SZA': [1657869393, 1658650499],
  'Taylor Swift': [1649434293, 1468058171],
  'Dua Lipa': [1538003843, 1714502827],
  'Olivia Rodrigo': [1560735480, 1582277652],
  'Billie Eilish': [1450695739, 1564531181],
  'Harry Styles': [1615585008, 1553953912],
  'Miley Cyrus': [1674691586],
  'Sabrina Carpenter': [1752214923],
  'Ed Sheeran': [1193701392, 1193701400],
  'Adele': [1544491233, 1544491998],
  'Beyoncé': [296016893],
  'Rihanna': [1441154437],
  'Mark Ronson': [943946671],
  'Bruno Mars': [573962555],
  'Eminem': [1440903439, 1495269629, 1440864098],
  'Kendrick Lamar': [1781353929, 1440882165, 1781270323],
  'Travis Scott': [1421658123, 1421243212],
  'Outkast': [1774799818],
  'Lizzo': [1634655870],
  'Nicki Minaj': [1440910489, 1440956801, 1638814933],
  'Cardi B': [1368105797, 1526747167],
  'Lil Nas X': [1468166326, 1559318719],
  'Missy Elliott': [1264527],
  'Aaliyah': [1769721513],
  'Megan Thee Stallion': [1510818269, 1501739781],
  'Post Malone': [1477880561, 1373506303],
  'M83': [1674217008],
  'Tame Impala': [1440826312, 1440838060],
  'MGMT': [284741737, 264720124],
  'Radiohead': [1679849823],
  'Vampire Weekend': [270425151, 1454428982],
  'Alice In Chains': [268435292, 311591709],
  'Lana Del Rey': [1779781782, 1440812085, 1440857081],
  'Frank Ocean': [1146195714],
  'Daniel Caesar': [1799080776, 1671667306],
  'Madilyn': [1608437310],
  'Prince': [1746833079],
  'Michael Jackson': [269573364],
  'Whitney Houston': [840431935],
  'Mariah Carey': [190175231],
  'TLC': [298575248],
  'Spice Girls': [1573849255],
  'U2': [1440729860],
  'Queen': [6781024437],
  'Fleetwood Mac': [202272624],
  'Nirvana': [1440783625],
  'Oasis': [1517447333, 1525933490],
  'Bob Marley': [1469575900, 1469575893],
  'Asake': [1760853699, 1688642838, 1636748672, 1616238860],
  'Davido': [1243164657, 1205929261, 1780380430, 1484518890, 1484518895, 1780380356, 1534199769],
  'Timi Dakolo': [1723552328, 1019120537, 1724430670, 1707088718, 1725289580],
  'Timi Dre & Oxlade': [6765480414],
  'Fireboy DML': [1486438122, 1486437332],
  'Rema': [1614063459, 1790699154, 1479694296, 1683358629],
  'Ayra Starr': [1642898573, 1738270376, 1827385189, 1880521218],
  'Tems': [1532252603, 1710052037, 1532252614],
  'Wizkid': [1531532767, 1627800107, 1471034860],
  'Fat Papi': [6785971649, 6773911198, 6785971652, 6780637837, 6785971653],
}

/** Merged with the verified additions (Don Toliver, Afrobeats, K-pop, Latin…). */
export const ARTIST_TRACK_IDS: Record<string, number[]> = {
  ...BASE_ARTIST_TRACK_IDS,
  ...ADDED_ARTIST_IDS,
}

/** Lane each artist sits in. */
const laneOfArtist = (artist: string): LaneId => {
  const name = artist.toLowerCase()
  const added = ADDED_ARTIST_LANES[artist]
  if (added) return added
  if (
    ['burna boy', 'oxlade', 'ruger', 'omah lay', 'kizz daniel', 'ckay',
     'adekunle', 'tyla', 'uncle waffles'].some((key) => name.includes(key))
  )
    return 'afrobeats'
  if (
    ['jung kook', 'bts', 'blackpink', 'lisa', 'jennie', 'rosé', 'rose',
     'newjeans', 'stray kids', 'twice', 'jimin', 'seventeen', 'aespa', 'ive',
     'le sserafim'].some((key) => name.includes(key))
  )
    return 'kpop'
  if (
    ['bad bunny', 'peso pluma', 'karol g', 'shakira', 'j balvin', 'rosalía',
     'rosalia', 'rauw alejandro', 'feid', 'maluma', 'ozuna', 'daddy yankee',
     'myke towers', 'grupo frontera', 'fuerza regida', 'becky g'].some((key) =>
      name.includes(key),
    )
  )
    return 'latin'
  if (
    ['don toliver', 'a$ap', 'tyler, the creator', 'j. cole', 'future',
     '21 savage', 'playboi carti', 'lil baby', 'gunna', 'metro boomin'].some(
      (key) => name.includes(key),
    )
  )
    return 'hip-hop'
  if (
    ['asake', 'davido', 'timi', 'fireboy', 'rema', 'ayra', 'tems', 'wizkid', 'fat papi'].some((key) =>
      name.includes(key),
    )
  )
    return 'afrobeats'
  if (
    ['drake', 'eminem', 'kendrick', 'travis scott', 'outkast', 'lil nas', 'missy',
     'aaliyah', 'megan', 'post malone', 'nicki', 'cardi'].some((key) => name.includes(key))
  )
    return 'hip-hop'
  if (
    ['doja', 'the weeknd', 'ariana grande', 'billie eilish', 'olivia rodrigo',
     'sabrina carpenter', 'miley cyrus', 'dua lipa', 'sza', 'summer walker',
     'brent faiyaz', 'steve lacy', 'chappell roan', 'gracie abrams',
     'tate mcrae', 'benson boone', 'teddy swims', 'shaboozey', 'hozier',
     'charli', 'lorde'].some((key) => name.includes(key))
  )
    return 'pop'
  if (
    ['m83', 'tame impala', 'frank ocean', 'lana del rey', 'mgmt', 'radiohead',
     'vampire weekend', 'alice in chains', 'daniel caesar', 'madilyn'].some((key) =>
      name.includes(key),
    )
  )
    return 'indie'
  if (
    ['prince', 'michael jackson', 'whitney houston', 'mariah carey', 'tlc', 'spice girls',
     'u2', 'queen', 'fleetwood mac', 'nirvana', 'oasis', 'bob marley', 'adele',
     'ed sheeran', 'rihanna', 'bruno mars', 'mark ronson'].some((key) =>
      name.includes(key),
    )
  )
    return 'vintage'
  return 'pop'
}

/** Artists in a lane, in the order they were listed. */
export function laneArtistNames(lane: LaneId): string[] {
  return Object.keys(ARTIST_TRACK_IDS).filter((artist) => laneOfArtist(artist) === lane)
}

const fromCatalog = (entries: typeof SEARCH_CATALOG): Track[] =>
  entries
    .filter((entry) => entry.art && entry.p)
    .map((entry) => ({
      id: `itunes-${entry.id}`,
      title: entry.title.slice(0, 120),
      artist: entry.artist.slice(0, 120),
      album: entry.album.slice(0, 120),
      artworkUrl: entry.art,
      previewUrl: entry.p,
      duration: entry.d,
      syncedLyrics: '',
    }))

/**
 * The lane shelf: each artist's verified line-up, so a lane is never empty even
 * before the live lookup has answered.
 */
export function laneTracks(lane: LaneId): Track[] {
  const fromIds = laneArtistNames(lane).flatMap((artist) =>
    fromCatalog(
      SEARCH_CATALOG.filter((entry) => entry.artist === artist),
    ),
  )
  const own = fromCatalog(SEARCH_CATALOG.filter((entry) => laneOfArtist(entry.artist) === lane))
  const seen = new Set<string>()
  return [...fromIds, ...own].filter((track) => {
    if (seen.has(track.id)) return false
    seen.add(track.id)
    return Boolean(track.artworkUrl && track.previewUrl)
  })
}

/** One artist's line-up: live lookup first, the catalog when Apple is unreachable. */
export async function artistPicks(artist: string, limit = 12): Promise<Track[]> {
  const wanted = artist.trim()
  if (!wanted) return []
  const ids = ARTIST_TRACK_IDS[wanted]
  if (ids?.length) {
    const live = await lookupTracks(ids, limit)
    if (live.length) return live
    const bundled = fromCatalog(SEARCH_CATALOG.filter((entry) => entry.artist === wanted))
    if (bundled.length) return bundled.slice(0, limit)
  }
  return searchTracks(wanted, limit)
}
