/**
 * The four directions on the plane.
 *
 * An infinite plane has no poles, so which way is north is a choice rather
 * than something the geometry settles. `src/math.ts` makes it: x runs east
 * and z runs north, which leaves a yaw as the bearing clockwise from north,
 * the same way a compass reads.
 *
 * The choice is not free, because the sandbox already put the Sun in the sky.
 * It stands a quarter of the way up in the south-west, so it is an afternoon
 * Sun on its way to setting in the west, and the east it rose from is out
 * over the sea. `tests/compass.test.ts` holds the Sun to that.
 */

import { asDegrees, asRadians, type Degrees, degreesOf } from './angle.ts'

/** One of the four directions. */
export type Cardinal = 'north' | 'east' | 'south' | 'west'

/** The directions in the order a bearing passes them, north first. */
export const CARDINALS: readonly Cardinal[] = ['north', 'east', 'south', 'west']

/** A bearing folded into 0 up to 360 degrees. */
export const bearing = (degrees: Degrees): Degrees => asDegrees(((degrees % 360) + 360) % 360)

/** The bearing one of the four sits at, in degrees clockwise from north. */
export const cardinalBearing = (which: Cardinal): Degrees => asDegrees(CARDINALS.indexOf(which) * 90)

/** Which of the four a bearing is nearest, each owning the 90 degrees around it. */
export const cardinal = (degrees: Degrees): Cardinal => CARDINALS[Math.round(bearing(degrees) / 90) % 4]

/** The bearing of a point that many metres east and north of the viewer. */
export const bearingTo = (east: number, north: number): Degrees =>
  bearing(degreesOf(asRadians(Math.atan2(east, north))))

/** How high a point that many metres up and that far out stands, in degrees. */
export const altitude = (up: number, out: number): Degrees => degreesOf(asRadians(Math.atan2(up, out)))
