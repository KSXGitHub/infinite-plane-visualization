/**
 * The Sun, the Moon and the planets, as fixed points in metres.
 *
 * The sandbox has no clock for the solar system: each body sits where it stood
 * on 30 December 2026, east, up and north of where the viewer starts. The
 * whole sky is turned so that the real Sun sits where the scene's light comes
 * from, which is why these numbers are not the ones an almanac prints.
 *
 * A magnitude here is the one the body would have at 1 AU, which is what lets
 * a single distance correction cover every one of them.
 */

import type { NameKey } from '../i18n/say.ts'
import type { Vec3 } from '../math.ts'

export interface Planet {
  /** What it is called, as the key the catalogues name it by. */
  readonly name: NameKey
  readonly at: Vec3
  /** Its radius in metres, which decides when it is drawn as a disc. */
  readonly radius: number
  /** Its apparent magnitude at 1 AU. */
  readonly magnitude: number
  readonly colour: Vec3
}

export const PLANETS: readonly Planet[] = [
  {
    name: 'sun',
    at: [-105945000000, 61801100000, -81224300000],
    radius: 6.957e8,
    magnitude: -26.74,
    colour: [1, 0.95, 0.82],
  },
  {
    name: 'moon',
    at: [278329000, 207274000, -162707000],
    radius: 1.7374e6,
    magnitude: 0.17,
    colour: [0.86, 0.85, 0.82],
  },
  {
    name: 'mercury',
    at: [-152485000000, 97654500000, -117462000000],
    radius: 2.4397e6,
    magnitude: -2.28,
    colour: [0.72, 0.68, 0.64],
  },
  {
    name: 'venus',
    at: [1348430000, 59881900000, -75086200000],
    radius: 6.0518e6,
    magnitude: -5.12,
    colour: [0.98, 0.93, 0.78],
  },
  {
    name: 'mars',
    at: [132346000000, 29049800000, -28683100000],
    radius: 3.3895e6,
    magnitude: -0.42,
    colour: [0.93, 0.5, 0.32],
  },
  {
    name: 'jupiter',
    at: [688775000000, 63499600000, -7409680000],
    radius: 6.9911e7,
    magnitude: -5.76,
    colour: [0.9, 0.78, 0.62],
  },
  {
    name: 'saturn',
    at: [-978595000000, -680860000000, 735680000000],
    radius: 5.8232e7,
    magnitude: -4.03,
    colour: [0.92, 0.82, 0.58],
  },
  {
    name: 'uranus',
    at: [472040000000, -1800850000000, 2072900000000],
    radius: 2.5362e7,
    magnitude: -0.66,
    colour: [0.62, 0.86, 0.9],
  },
  {
    name: 'neptune',
    at: [-3474850000000, -2010930000000, 1999690000000],
    radius: 2.4622e7,
    magnitude: 0.48,
    colour: [0.38, 0.55, 0.95],
  },
]

/** The Sun, which lights every other body and is drawn with its own glare. */
export const SUN = PLANETS[0]

/** Which way Saturn's pole points, so that its rings are drawn at the right tilt. */
export const SATURN_POLE: Vec3 = [0.2838, -0.9214, -0.2655]
