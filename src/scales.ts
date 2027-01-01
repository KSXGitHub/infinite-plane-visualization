/**
 * What each slider's position means.
 *
 * Eye height and gravity both run over many orders of magnitude and both have
 * to reach zero, so each uses `asinh`, which is linear through zero and
 * logarithmic further out. That is what makes the middle of the height slider
 * a real position on the ground rather than an asymptote.
 *
 * Frame height and field of view have no zero to reach, so each is plain
 * logarithmic between its two ends.
 */

import { ONE_GRAVITY_TURN, RADIANS, STANDING_HEIGHT } from './constants.ts'
import type { Sandbox } from './state.ts'

/** The height slider reaches 30,000 km each way, through the ground at its middle. */
const HEIGHT_SPAN = Math.asinh(3e7 / 0.5)

export const heightAt = (v: number): number => 0.5 * Math.sinh((2 * v - 1) * HEIGHT_SPAN)

export const heightTo = (h: number): number => (Math.asinh(h / 0.5) / HEIGHT_SPAN + 1) / 2

/** Where the ground sits on the height slider, which its mark is placed at. */
export const ON_GROUND = heightTo(0)

/** Where a standing adult's eyes sit on the height slider, which its mark is placed at. */
export const STANDING = heightTo(STANDING_HEIGHT)

/**
 * Keep the eye clear of the ground plane by 5 cm.
 *
 * Standing exactly on it puts the eye in the one place where the view is a
 * line, which reads as a broken frame rather than as the edge case it is.
 */
export const offGround = (h: number): number => (Math.abs(h) < 0.05 ? (h < 0 ? -0.05 : 0.05) : h)

/** The gravity slider reaches the strength that turns light back within 100 m. */
const GRAVITY_SPAN = Math.asinh(ONE_GRAVITY_TURN / 100 / 1e-6)

export const gravityAt = (v: number): number => 1e-6 * Math.sinh(v * GRAVITY_SPAN)

export const gravityTo = (g: number): number => Math.asinh(g / 1e-6) / GRAVITY_SPAN

/** Where one standard gravity sits on the slider, which its mark is placed at. */
export const ONE_G = gravityTo(1)

/** The frame-height slider runs from 2 m to 10²⁶ m. */
const FRAME_LOW = Math.log(2)
const FRAME_HIGH = Math.log(1e26)

export const frameAt = (v: number): number => Math.exp(FRAME_LOW + (FRAME_HIGH - FRAME_LOW) * v)

export const frameTo = (w: number): number => (Math.log(w) - FRAME_LOW) / (FRAME_HIGH - FRAME_LOW)

/** The field-of-view slider runs from a spyglass to wider than the eye. */
const FOV_LOW = Math.log(0.1)
const FOV_HIGH = Math.log(115)

export const fovAt = (v: number): number => Math.exp(FOV_LOW + (FOV_HIGH - FOV_LOW) * v)

export const fovTo = (fov: number): number => (Math.log(fov) - FOV_LOW) / (FOV_HIGH - FOV_LOW)

/** How tall the frame is at the focus point, in metres. */
export const frame = (state: Sandbox): number => 2 * state.D * Math.tan((state.fov * RADIANS) / 2)

/** Set the camera distance so that the frame is `w` metres tall. */
export const setFrame = (state: Sandbox, w: number): void => {
  state.D = Math.min(1e26, Math.max(2, w)) / (2 * Math.tan((state.fov * RADIANS) / 2))
}

/** How far the air lets the viewer see, in metres. */
export const visibility = (state: Sandbox): number => 400e3 * (2e3 / 400e3) ** state.air

/**
 * How fast light is lost to the air per metre, which the shaders take as
 * `uAir`. Zero where there is no air, so the whole haze path is skipped.
 */
export const extinction = (state: Sandbox): number => (state.air > 0 ? 3.9 / visibility(state) : 0)
