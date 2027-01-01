/**
 * How a number is written where the page shows it.
 *
 * The page's own text is read by somebody who has never seen the code, so each
 * of these is exact and plain: a distance carries the unit it is large enough
 * for, an angle carries as many digits as it is worth, and a gravity too large
 * for digits is written as a power of ten.
 */

import type { Degrees } from './angle.ts'
import { AU, LIGHT_YEAR } from './constants.ts'
import type { Say } from './i18n/say.ts'

/**
 * A number to `digits` significant figures, with the trailing zeros dropped.
 *
 * Past a thousand the digits are grouped and the fraction goes, because a
 * distance of "1.23 km" reads better than one of "1230 m" and a count of
 * "1,234" better than either. The grouping and the decimal mark belong to the
 * language, which is why every caller carries a catalogue.
 */
export const sig = (say: Say, n: number, digits = 2): string =>
  +n.toPrecision(digits) >= 1000
    ? Math.round(+n.toPrecision(Math.max(digits, 3))).toLocaleString(say.tag)
    : (+n.toPrecision(digits)).toLocaleString(say.tag, { maximumFractionDigits: 20 })

/** A count of whole things, grouped the way the language groups digits. */
export const count = (say: Say, n: number): string => Math.trunc(n).toLocaleString(say.tag)

/** A speed in metres a second, to one more digit than a whole number gives. */
export const speed = (say: Say, ms: number): string => say.panel.metresASecond(sig(say, ms, 3))

/** A distance in metres, in the largest unit it fills. */
export const dist = (say: Say, m: number): string =>
  m < 1
    ? `${sig(say, m * 100)} ${say.unit.centimetre}`
    : m < 1000
      ? `${sig(say, m, 3)} ${say.unit.metre}`
      : m < 1e9
        ? `${sig(say, m / 1000, 3)} ${say.unit.kilometre}`
        : m < 1e14
          ? `${sig(say, m / AU, 3)} ${say.unit.astronomical}`
          : m < 1e6 * LIGHT_YEAR
            ? `${sig(say, m / LIGHT_YEAR, 3)} ${say.unit.lightYear}`
            : m < 1e9 * LIGHT_YEAR
              ? `${sig(say, m / LIGHT_YEAR / 1e6, 3)} ${say.unit.millionLightYears}`
              : `${sig(say, m / LIGHT_YEAR / 1e9, 3)} ${say.unit.billionLightYears}`

const SUPERSCRIPTS = '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'
const PLAIN = '-0123456789'

/** An exponent as the superscript digits a power of ten is written with. */
export const sup = (n: number): string => String(n).replace(/./g, c => SUPERSCRIPTS[PLAIN.indexOf(c)] ?? c)

/** A gravity in multiples of one standard gravity. */
export const gfmt = (say: Say, g: number): string => {
  if (g >= 0.01 && g < 1e4) {
    return `${sig(say, g)} ${say.unit.gravity}`
  }
  const [a, b] = g.toExponential(1).split('e')
  return `${sig(say, +a)} × 10${sup(+b)} ${say.unit.gravity}`
}

/** An angle in degrees, as many digits as it is worth and no more. */
export const deg = (say: Say, d: Degrees): string => {
  const a = Math.abs(d)
  return a === 0
    ? `${count(say, 0)}°`
    : a < 1e-4
      ? say.unit.underAngle
      : a >= 10
        ? `${count(say, Math.round(a))}°`
        : a >= 1
          ? `${(+a.toFixed(1)).toLocaleString(say.tag, { minimumFractionDigits: 1 })}°`
          : `${sig(say, a, 2)}°`
}
