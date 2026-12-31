/**
 * The two sky catalogues, read from the CSV files beside the page.
 *
 * Each is held as one typed array per column rather than one object per body,
 * because every body is visited once a frame and an array of 8,801 objects
 * would be walked as 8,801 pointers.
 *
 * A magnitude is stored as it would be seen from one metre away, so that a
 * body's brightness at the distance it is actually drawn at is one correction
 * from its stored value whatever that distance is.
 */

import { LIGHT_YEAR } from '../constants.ts'

/** Which catalogue: the stars, or the galaxies. */
export type Kind = 'stars' | 'galaxies'

/** The columns of one catalogue. Every array holds `n` entries. */
export interface Catalogue {
  readonly n: number
  /** Where the body is, in metres east, up and north of where the viewer starts. */
  readonly x: Float64Array
  readonly y: Float64Array
  readonly z: Float64Array
  /** Its magnitude as seen from one metre away. */
  readonly m: Float64Array
  /** 10⁶ divided by its temperature in kelvin, which is what the tint reads. */
  readonly mi: Float64Array
  /** Its radius in metres. Only a galaxy is drawn large enough to have one. */
  readonly r: Float64Array
  /** How round it looks, from 0 for edge-on to 1 for face-on. */
  readonly q: Float64Array
  /** Which way its major axis points. */
  readonly ax: Float64Array
  readonly ay: Float64Array
  readonly az: Float64Array
  readonly name: readonly string[]
}

/** How much brighter a magnitude is at one metre than at the catalogue's distance. */
const TO_ONE_METRE = 87.447

/** The file each catalogue is read from, and the unit its positions are in. */
const SOURCE: Record<Kind, { readonly file: string; readonly unit: number }> = {
  stars: { file: 'stars.csv', unit: LIGHT_YEAR },
  galaxies: { file: 'galaxies.csv', unit: LIGHT_YEAR * 1e6 },
}

/** Every galaxy is given one temperature, which is the colour of old starlight. */
const GALAXY_TINT = 195

/**
 * A star's temperature from its colour index.
 *
 * The fit is Ballesteros', which turns a B-V colour index into a temperature
 * in kelvin. Bluer than -0.4 the fit runs away, so it is held there.
 */
const starTint = (colourIndex: number): number => {
  const b = Math.max(-0.4, colourIndex)
  return 1e6 / (4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62)))
}

const columns = (n: number): Float64Array => new Float64Array(n)

/**
 * Read a catalogue from the text of its file.
 *
 * The first line is the header and is dropped. The name is the last field of
 * each row, so a catalogue may carry columns between the ones read here
 * without the name moving.
 */
export const parse = (text: string, kind: Kind): Catalogue => {
  const rows = text
    .trim()
    .split('\n')
    .slice(1)
    .map(line => line.split(','))
  const n = rows.length
  const table = {
    n,
    x: columns(n),
    y: columns(n),
    z: columns(n),
    m: columns(n),
    mi: columns(n),
    r: columns(n),
    q: columns(n),
    ax: columns(n),
    ay: columns(n),
    az: columns(n),
    name: [] as string[],
  }
  const { unit } = SOURCE[kind]
  rows.forEach((a, i) => {
    table.x[i] = +a[0] * unit
    table.y[i] = +a[1] * unit
    table.z[i] = +a[2] * unit
    table.m[i] = +a[3] - TO_ONE_METRE
    if (kind === 'stars') {
      table.mi[i] = starTint(+a[4])
    } else {
      table.mi[i] = GALAXY_TINT
      // A galaxy's radius is catalogued in thousands of light-years.
      table.r[i] = +a[4] * LIGHT_YEAR * 1e3
      table.q[i] = +a[5]
      table.ax[i] = +a[6]
      table.ay[i] = +a[7]
      table.az[i] = +a[8]
    }
    table.name.push(a[a.length - 1])
  })
  return table
}

/** How a catalogue's loading is going. */
export type Loading = 'loading' | 'failed'

/** Both catalogues, each read once and kept. */
export class Sky {
  stars: Catalogue | null = null
  galaxies: Catalogue | null = null
  readonly state: Partial<Record<Kind, Loading>> = {}

  get(kind: Kind): Catalogue | null {
    return kind === 'stars' ? this.stars : this.galaxies
  }

  /**
   * Start reading a catalogue, once.
   *
   * A second call while the first is in flight, or after it has finished
   * either way, does nothing: a catalogue that failed is not retried, because
   * the panel says to reload the page instead.
   */
  load(kind: Kind, read: (file: string) => Promise<string>, done: () => void): void {
    if (this.get(kind) || this.state[kind] !== undefined) {
      return
    }
    this.state[kind] = 'loading'
    read(SOURCE[kind].file).then(
      text => {
        this[kind] = parse(text, kind)
        delete this.state[kind]
        done()
      },
      () => {
        this.state[kind] = 'failed'
        done()
      },
    )
  }
}

/** Read a file beside the page, refusing anything the server did not serve. */
export const fetchText = async (file: string): Promise<string> => {
  const response = await fetch(file)
  if (!response.ok) {
    throw new Error(`${file}: the server answered ${response.status}`)
  }
  return response.text()
}
