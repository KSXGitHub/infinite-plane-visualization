/**
 * Where the camera is and which way it faces.
 *
 * `view` answers every question the shaders and the CPU projection ask, and
 * both arrangements of the camera produce the same set of fields, so nothing
 * downstream has to branch on which one it is looking at.
 *
 * `k` is one over the camera distance, so `k` at 0 is parallel projection
 * exactly rather than a large number standing in for it. That is why the
 * slider can reach the parallel end at all.
 */

import { asDegrees, radiansOf } from './angle.ts'
import { ONE_GRAVITY_TURN } from './constants.ts'
import type { Vec3 } from './math.ts'
import { offGround } from './scales.ts'
import type { Sandbox } from './state.ts'

/** Which way the viewer faces: forward, right, and up. */
export interface Basis {
  f: Vec3
  r: Vec3
  u: Vec3
}

export interface View extends Basis {
  /** The focus point: where the frame is measured and what the camera looks at. */
  F: Vec3
  /** One over the camera distance. 0 is parallel projection. */
  k: number
  /** The camera distance in metres. */
  D: number
  /**
   * How far apart falling sight lines start: 0 at the eye, where they all
   * leave one point, and 1 in parallel projection, where they start side by
   * side. The shaders take it as `uG`.
   */
  G: number
  /** How far back along a sight line the camera itself is, as a negative length. */
  lm: number
  /** Where sight lines start, which in parallel projection is a plane of points. */
  start: Vec3
  /** Where the eye is, for the air, the sphere of view and what is underground. */
  eye: Vec3
  /** Half the frame height at the focus point, in metres. */
  half: number
}

/** Forward, right and up, from the viewer's yaw and pitch. */
export const basis = (state: Sandbox): Basis => {
  const y = radiansOf(state.yaw)
  const p = radiansOf(state.pitch)
  const a = Math.sin(y)
  const c = Math.cos(y)
  // Exactly level is spelled out rather than left to `sin`, because the
  // edge-on view and the readout both test the pitch against zero.
  const s = state.pitch === 0 ? 0 : Math.sin(p)
  const q = Math.cos(p)
  return { f: [q * a, s, q * c], r: [c, 0, -a], u: [-s * a, q, -s * c] }
}

/**
 * How far out light turns back, in metres, or 0 where it travels straight.
 *
 * The shaders take it as `uL`. Earth's pane always gets 0: the falling-light
 * paths are the plane's own geometry and have no meaning on a ball.
 */
export const L = (state: Sandbox): number => (state.g > 0 && state.world !== 1 ? ONE_GRAVITY_TURN / state.g : 0)

/**
 * The eye height the scene is actually drawn at.
 *
 * Below a depth of `L` light can never climb back up, so the viewer is held
 * just short of it rather than sent somewhere nothing can be seen from.
 */
export const H = (state: Sandbox): number => {
  const l = L(state)
  return l ? Math.max(state.h, -0.95 * l) : state.h
}

export const view = (state: Sandbox): View => {
  const { f, r, u } = basis(state)
  const t = Math.tan(radiansOf(state.fov) / 2)
  if (state.b === 0) {
    const h = H(state)
    const D = Math.max(Math.abs(h), 1)
    const F: Vec3 = [f[0] * D, f[1] * D + h, f[2] * D]
    const eye: Vec3 = [0, h, 0]
    return { f, r, u, F, k: 1 / D, D, G: 0, lm: 0, start: [0, h, 0], eye, half: D * t }
  }
  const F: Vec3 = [0, state.Fy, 0]
  const k = (1 - state.b) ** 2 / state.D
  const start: Vec3 = [F[0] - f[0] * state.D, F[1] - f[1] * state.D, F[2] - f[2] * state.D]
  const atEye: Vec3 = [F[0] - f[0] / k, F[1] - f[1] / k, F[2] - f[2] / k]
  const placed = state.b === 1 || L(state) ? start : atEye
  const eye: Vec3 = [placed[0], offGround(placed[1]), placed[2]]
  return {
    f,
    r,
    u,
    F,
    k,
    D: state.D,
    G: 1 - k * state.D,
    // In parallel projection no point is far enough back to be the camera.
    lm: state.b === 1 ? -1e30 : state.D - 1 / k,
    start,
    eye,
    half: state.D * t,
  }
}

/**
 * Move from a standing eye to a camera that has retreated from a focus point,
 * leaving the view as close to unchanged as the two arrangements allow.
 *
 * The focus point is put where the viewer is looking: on the ground where the
 * view meets it, and otherwise at a distance that keeps the scene in frame.
 */
export const latch = (state: Sandbox): void => {
  if (state.b > 0) {
    return
  }
  const g = L(state)
  const h = (state.h = H(state))
  // Looking away from the plane with nothing else to aim at, the focus point
  // would land behind the viewer, so the view is levelled first.
  if (state.pitch * h > 0 && !(g && h > 0)) {
    state.pitch = asDegrees(0)
  }
  const { f } = basis(state)
  const a = Math.abs(h)
  const D = f[1] * h < 0 ? Math.min(a / Math.abs(f[1]), 40 * a) : 25 * a
  state.x += f[0] * D
  state.z += f[2] * D
  state.Fy = h + f[1] * D
  if (Math.abs(state.Fy) < 1e-6 * D) {
    state.Fy = 0
  }
  state.D = D
}

/** Move back to a standing eye, putting the viewer where the camera was. */
export const unlatch = (state: Sandbox): void => {
  const { f } = basis(state)
  state.h = offGround(Math.min(3e7, Math.max(-3e7, state.Fy - f[1] * state.D)))
  state.x -= f[0] * state.D
  state.z -= f[2] * state.D
  state.b = 0
}

/** Put the camera at `b` along the slider, latching or unlatching as it passes 0. */
export const setB = (state: Sandbox, b: number): void => {
  const to = Math.min(1, Math.max(0, b))
  if (to > 0 && state.b === 0) {
    latch(state)
    state.b = to
  } else if (to === 0 && state.b > 0) {
    unlatch(state)
  } else {
    state.b = to
  }
}
