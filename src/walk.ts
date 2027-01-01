/**
 * Walking, climbing and pushing the frame, which the keys and the stick ask
 * for and which happen by however long the last frame took.
 *
 * Away from the eye the camera looks at a frame rather than stands in the
 * plane, so the same keys move it over the ground and resize the frame rather
 * than change the eye's height.
 */

import { asDegrees, radiansOf } from './angle.ts'
import { H } from './camera.ts'
import { frame, setFrame } from './scales.ts'
import type { Sandbox } from './state.ts'

/** How fast walking is, as a fraction of the height above the ground. */
const WALK = 0.9

/** The slowest walking speed, in metres a second. */
const WALK_FLOOR = 4

/** How much faster walking is with shift held. */
const SPRINT = 6

/** How fast Q and E climb, as a rate. */
const CLIMB = 1.6

/** How far above or below the plane the eye can be taken, in metres. */
const CLIMB_LIMIT = 3e7

/** How far the eye stops short of the plane on its way through, in metres. */
const SKIN = 0.05

/** What a frame this far from the camera stands on the ground. */
const FRAME_WALK = 0.45

/**
 * Zoom by a factor: at the eye it scales the field of view, and away from the
 * eye the frame, because there is no angle to narrow there.
 */
export const zoomBy = (state: Sandbox, factor: number): void => {
  if (state.b) {
    setFrame(state, frame(state) * factor)
  } else {
    state.fov = asDegrees(Math.min(115, Math.max(0.1, state.fov * factor)))
  }
}

/**
 * Move the sandbox by one frame's worth of whatever is being held, and say
 * whether anything moved.
 */
export const walk = (
  state: Sandbox,
  keys: ReadonlySet<string>,
  joy: readonly [number, number],
  dt: number,
): boolean => {
  const held = (...codes: readonly string[]): number => (codes.some(code => keys.has(code)) ? 1 : 0)
  const mx = joy[0] + held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
  const mz = -joy[1] + held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
  const my = held('KeyE') - held('KeyQ')
  if (!mx && !mz && !my) {
    return false
  }
  const speed =
    (state.b ? frame(state) * FRAME_WALK : Math.max(WALK_FLOOR, Math.abs(state.h) * WALK)) *
    (held('ShiftLeft', 'ShiftRight') ? SPRINT : 1) *
    dt
  const y = radiansOf(state.yaw)
  state.x += (mx * Math.cos(y) + mz * Math.sin(y)) * speed
  state.z += (mz * Math.cos(y) - mx * Math.sin(y)) * speed
  if (my) {
    if (state.b) {
      setFrame(state, frame(state) * Math.exp(my * dt * CLIMB))
    } else {
      state.h = Math.min(
        CLIMB_LIMIT,
        Math.max(-CLIMB_LIMIT, 0.5 * Math.sinh(Math.asinh(H(state) / 0.5) + my * dt * CLIMB)),
      )
      // Passing through the ground stops at a hand's breadth either side, so
      // that the eye is never exactly in the surface.
      if (Math.abs(state.h) < SKIN) {
        state.h = my * SKIN
      }
    }
  }
  return true
}
