import { ok, rejects, strictEqual } from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, test } from 'node:test'
import { fetchText, parse, Sky } from '../src/sky/catalogue.ts'
import { LIGHT_YEAR } from '../src/constants.ts'

/** Two stars, written as the catalogue file writes them. */
const STARS = 'x,y,z,mag,bv,name\n1,2,3,-1.46,0.01,Sirius\n-4,5,-6,0.03,0.58,Vega\n'

/** One galaxy, written as the catalogue file writes them. */
const GALAXIES = 'x,y,z,mag,kly,q,ax,ay,az,name\n0.77,0.1,-0.2,3.44,110,0.32,0.1,0.9,0.4,Andromeda\n'

describe('parse', () => {
  test('drops the header and reads one body a row', () => {
    strictEqual(parse(STARS, 'stars').n, 2)
    strictEqual(parse(GALAXIES, 'galaxies').n, 1)
  })

  /** A star's position is catalogued in light-years and held in metres. */
  test('reads a star position in light-years', () => {
    const table = parse(STARS, 'stars')
    strictEqual(table.x[0], 1 * LIGHT_YEAR)
    strictEqual(table.y[0], 2 * LIGHT_YEAR)
    strictEqual(table.z[0], 3 * LIGHT_YEAR)
    strictEqual(table.x[1], -4 * LIGHT_YEAR)
  })

  /** A galaxy's position is catalogued in millions of light-years. */
  test('reads a galaxy position in millions of light-years', () => {
    strictEqual(parse(GALAXIES, 'galaxies').x[0], 0.77 * (LIGHT_YEAR * 1e6))
  })

  /**
   * A magnitude is stored as it would be seen from one metre away, so that a
   * body's brightness at the distance it is drawn at is one correction from
   * the stored value whatever that distance is.
   */
  test('stores a magnitude as seen from one metre', () => {
    const table = parse(STARS, 'stars')
    strictEqual(table.m[0], -1.46 - 87.447)
    strictEqual(table.m[1], 0.03 - 87.447)
  })

  /** The name is the last field, so a catalogue may carry columns before it. */
  test('reads the name from the last field', () => {
    strictEqual(parse(STARS, 'stars').name[0], 'Sirius')
    strictEqual(parse(GALAXIES, 'galaxies').name[0], 'Andromeda')
  })

  /** A bluer star is hotter, and the tint column holds 10⁶ over the temperature. */
  test('reads a bluer star as hotter', () => {
    const table = parse(STARS, 'stars')
    ok(table.mi[0] < table.mi[1], `${table.mi[0]} against ${table.mi[1]}`)
  })

  /** Every galaxy is given one temperature, the colour of old starlight. */
  test('gives every galaxy one temperature', () => {
    const two = parse(`${GALAXIES}0,1,0,9.1,30,0.8,0,1,0,Triangulum\n`, 'galaxies')
    strictEqual(two.mi[0], two.mi[1])
  })

  /** A galaxy's radius is catalogued in thousands of light-years. */
  test('reads a galaxy radius in thousands of light-years', () => {
    strictEqual(parse(GALAXIES, 'galaxies').r[0], 110 * LIGHT_YEAR * 1e3)
  })

  test('reads how round a galaxy looks and which way it lies', () => {
    const table = parse(GALAXIES, 'galaxies')
    strictEqual(table.q[0], 0.32)
    strictEqual(table.ax[0], 0.1)
    strictEqual(table.ay[0], 0.9)
    strictEqual(table.az[0], 0.4)
  })

  /** A star is a point, so it has no radius for the sprite to read. */
  test('gives a star no radius', () => {
    strictEqual(parse(STARS, 'stars').r[0], 0)
  })

  test('reads a file that ends without a newline', () => {
    strictEqual(parse(STARS.trimEnd(), 'stars').n, 2)
  })
})

describe('Sky', () => {
  test('has neither catalogue to start with', () => {
    const sky = new Sky()
    strictEqual(sky.get('stars'), null)
    strictEqual(sky.get('galaxies'), null)
  })

  test('reads a catalogue once it is asked for', async () => {
    const sky = new Sky()
    let finished = false
    sky.load(
      'stars',
      async () => STARS,
      () => {
        finished = true
      },
    )
    strictEqual(sky.state.stars, 'loading')
    await new Promise(resolve => setTimeout(resolve, 0))
    ok(finished, 'the caller was not told')
    strictEqual(sky.state.stars, undefined)
    strictEqual(sky.get('stars')?.n, 2)
  })

  /** A second call while the first is in flight must not read the file twice. */
  test('reads a catalogue once however often it is asked for', async () => {
    const sky = new Sky()
    let reads = 0
    const read = async (): Promise<string> => {
      reads++
      return STARS
    }
    sky.load('stars', read, () => {})
    sky.load('stars', read, () => {})
    await new Promise(resolve => setTimeout(resolve, 0))
    sky.load('stars', read, () => {})
    strictEqual(reads, 1)
  })

  /**
   * A catalogue that failed is not retried, because the panel says to reload
   * the page instead. Retrying would contradict what the viewer is told.
   */
  test('does not retry a catalogue that failed', async () => {
    const sky = new Sky()
    let reads = 0
    const read = async (): Promise<string> => {
      reads++
      throw new Error('no')
    }
    sky.load('galaxies', read, () => {})
    await new Promise(resolve => setTimeout(resolve, 0))
    strictEqual(sky.state.galaxies, 'failed')
    sky.load('galaxies', read, () => {})
    await new Promise(resolve => setTimeout(resolve, 0))
    strictEqual(reads, 1)
    strictEqual(sky.get('galaxies'), null)
  })

  /** The caller is told either way, so the panel can say what happened. */
  test('tells the caller when a catalogue fails', async () => {
    const sky = new Sky()
    let finished = false
    sky.load(
      'galaxies',
      async () => {
        throw new Error('no')
      },
      () => {
        finished = true
      },
    )
    await new Promise(resolve => setTimeout(resolve, 0))
    ok(finished, 'the caller was not told')
  })

  test('holds the two catalogues apart', async () => {
    const sky = new Sky()
    sky.load(
      'stars',
      async () => STARS,
      () => {},
    )
    sky.load(
      'galaxies',
      async () => GALAXIES,
      () => {},
    )
    await new Promise(resolve => setTimeout(resolve, 0))
    strictEqual(sky.get('stars')?.n, 2)
    strictEqual(sky.get('galaxies')?.n, 1)
  })
})

describe('fetchText', () => {
  /**
   * A server that answers 404 serves its own error page, which would be parsed
   * as a catalogue of nothing rather than reported as a failure.
   */
  test('refuses what the server did not serve', async () => {
    const real = globalThis.fetch
    globalThis.fetch = async (): Promise<Response> => new Response('not found', { status: 404 })
    try {
      await rejects(fetchText('stars.csv'), /the server answered 404/)
    } finally {
      globalThis.fetch = real
    }
  })

  test('hands back the text the server served', async () => {
    const real = globalThis.fetch
    globalThis.fetch = async (): Promise<Response> => new Response('x,y\n1,2\n')
    try {
      strictEqual(await fetchText('stars.csv'), 'x,y\n1,2\n')
    } finally {
      globalThis.fetch = real
    }
  })
})

describe('the catalogues beside the page', () => {
  /**
   * The two files the page reads are in the repository, so the parse is held
   * to the real catalogues rather than only to the rows a test writes itself.
   */
  test('read the stars the page ships', async () => {
    const table = parse(await readFile('public/stars.csv', 'utf8'), 'stars')
    ok(table.n > 8000, `the catalogue holds ${table.n} stars`)
    ok(table.name.includes('Sirius'), 'Sirius is not in the catalogue')
    for (let i = 0; i < table.n; i++) {
      ok(Number.isFinite(table.x[i]), `star ${i} has no position`)
      ok(Number.isFinite(table.m[i]), `star ${i} has no magnitude`)
      ok(table.mi[i] > 0, `star ${i} has a temperature of ${1e6 / table.mi[i]} K`)
    }
  })

  test('read the galaxies the page ships', async () => {
    const table = parse(await readFile('public/galaxies.csv', 'utf8'), 'galaxies')
    ok(table.n > 100, `the catalogue holds ${table.n} galaxies`)
    for (let i = 0; i < table.n; i++) {
      ok(table.r[i] > 0, `galaxy ${i} has a radius of ${table.r[i]}`)
      ok(table.q[i] >= 0 && table.q[i] <= 1, `galaxy ${i} is ${table.q[i]} round`)
    }
  })
})
