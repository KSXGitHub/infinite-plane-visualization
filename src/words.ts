/**
 * How a number is written where the page shows it.
 *
 * The page's own text is read by somebody who has never seen the code, so each
 * of these is exact and plain: a distance carries the unit it is large enough
 * for, an angle carries as many digits as it is worth, and a gravity too large
 * for digits is written as a power of ten.
 */

import { AU, LIGHT_YEAR } from './constants.ts'
import type { Frame } from './math.ts'

/**
 * A number to `digits` significant figures, with the trailing zeros dropped.
 *
 * Past a thousand the digits are grouped and the fraction goes, because a
 * distance of "1.23 km" reads better than one of "1230 m" and a count of
 * "1,234" better than either.
 */
export const sig = (n: number, digits = 2): string =>
  +n.toPrecision(digits) >= 1000
    ? Math.round(+n.toPrecision(Math.max(digits, 3))).toLocaleString('en')
    : String(+n.toPrecision(digits))

/** A distance in metres, in the largest unit it fills. */
export const dist = (m: number): string =>
  m < 1
    ? `${sig(m * 100)} cm`
    : m < 1000
      ? `${sig(m, 3)} m`
      : m < 1e9
        ? `${sig(m / 1000, 3)} km`
        : m < 1e14
          ? `${sig(m / AU, 3)} AU`
          : m < 1e6 * LIGHT_YEAR
            ? `${sig(m / LIGHT_YEAR, 3)} light-years`
            : m < 1e9 * LIGHT_YEAR
              ? `${sig(m / LIGHT_YEAR / 1e6, 3)} million light-years`
              : `${sig(m / LIGHT_YEAR / 1e9, 3)} billion light-years`

const SUPERSCRIPTS = '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'
const PLAIN = '-0123456789'

/** An exponent as the superscript digits a power of ten is written with. */
export const sup = (n: number): string => String(n).replace(/./g, c => SUPERSCRIPTS[PLAIN.indexOf(c)] ?? c)

/** A gravity in multiples of one standard gravity. */
export const gfmt = (g: number): string => {
  if (g >= 0.01 && g < 1e4) {
    return `${sig(g)} g`
  }
  const [a, b] = g.toExponential(1).split('e')
  return `${+a} × 10${sup(+b)} g`
}

/** An angle in degrees, as many digits as it is worth and no more. */
export const deg = (d: number): string => {
  const a = Math.abs(d)
  return a < 1e-4 ? 'under 0.0001°' : a >= 10 ? `${a.toFixed(0)}°` : a >= 1 ? `${a.toFixed(1)}°` : `${sig(a, 2)}°`
}

/** How parallel two edges have to be before the shape is called a trapezium. */
const PARALLEL = 0.004

/**
 * What the painted square looks like from here.
 *
 * The square is a square on the ground, so what the frame shows of it is the
 * claim the whole sandbox is about: perspective makes it a trapezium, parallel
 * projection a rhombus, and edge-on a line.
 *
 * `corners` is its four corners in frame coordinates, a corner being nothing
 * where no sight line reaches it. `asp` is the frame's width in half-frames
 * and `height` its height in pixels.
 */
export const shape = (corners: readonly (Frame | null)[], asp: number, height: number): string => {
  const q = corners.filter(p => p !== null)
  if (q.length === 0) {
    return 'Behind you'
  }
  if (q.length !== corners.length) {
    return 'Partly behind you'
  }
  const outside = [0, 1].some(i => {
    const m = i ? 1 : asp
    return q.every(p => p[i] > m) || q.every(p => p[i] < -m)
  })
  if (outside) {
    return 'Out of view'
  }
  const spread = Math.max(...[0, 1].map(i => Math.max(...q.map(p => p[i])) - Math.min(...q.map(p => p[i]))))
  if ((spread * height) / 2 < 4) {
    return 'A speck, too small to tell'
  }
  const e = q.map((p, i) => [q[(i + 1) % 4][0] - p[0], q[(i + 1) % 4][1] - p[1]] as const)
  const n = e.map(a => Math.hypot(a[0], a[1]))
  if (Math.min(...n) < 1e-7 * Math.max(...n) || Math.max(...n) === 0) {
    return 'A line'
  }
  const par = (a: number, b: number): boolean =>
    Math.abs(e[a][0] * e[b][1] - e[a][1] * e[b][0]) / n[a] / n[b] < PARALLEL
  const A = par(0, 2)
  const B = par(1, 3)
  const area = Math.abs(e[0][0] * e[1][1] - e[0][1] * e[1][0])
  if (area < 1e-3 * Math.max(...n) ** 2) {
    return 'A line'
  }
  if (A && B) {
    const equal = Math.abs(n[0] / n[1] - 1) < 0.01
    const right = Math.abs(e[0][0] * e[1][0] + e[0][1] * e[1][1]) / n[0] / n[1] < 0.01
    return equal && right ? 'A square' : equal ? 'A rhombus' : right ? 'A rectangle' : 'A parallelogram'
  }
  return A || B ? 'A trapezium' : 'A lopsided four-sided shape, no sides parallel'
}
