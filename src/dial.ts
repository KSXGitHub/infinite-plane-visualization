/**
 * Where a bearing sits on a circle drawn with the viewer's heading at the top.
 *
 * A circle the page turns with the viewer draws a bearing at the angle it
 * makes with that heading rather than at the angle it makes with north. Every
 * such circle reads its placement from here, so all of them put a direction in
 * the same place.
 *
 * A position is in pixels from the top left of the square the circle is drawn
 * in, which is how both a canvas and a box of the page measure one.
 */

import { asDegrees, asRadians, type Degrees, degreesOf, radiansOf } from './angle.ts'
import { bearing } from './compass.ts'

/** Where a bearing sits on a circle of that size, `inset` pixels in from its rim. */
export const dialAt = (size: number, inset: number, degrees: Degrees, yaw: Degrees): readonly [number, number] => {
  const mid = size / 2
  const out = mid - inset
  const turn = radiansOf(asDegrees(degrees - yaw))
  return [mid + Math.sin(turn) * out, mid - Math.cos(turn) * out]
}

/** Which bearing a point on that circle lies in, which `dialAt` undoes. */
export const dialBearing = (size: number, x: number, y: number, yaw: Degrees): Degrees => {
  const mid = size / 2
  return bearing(asDegrees(yaw + degreesOf(asRadians(Math.atan2(x - mid, mid - y)))))
}
