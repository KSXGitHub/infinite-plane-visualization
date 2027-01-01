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

import { asDegrees, asRadians, type Degrees, degreesOf, radiansOf } from './angle.ts'
import { ONE_GRAVITY_TURN, SOLAR_SCHWARZSCHILD_RADIUS, STANDING_HEIGHT } from './constants.ts'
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

/**
 * The strength at which the plane stands in for the horizon of a black hole
 * of the Sun's mass, in standard gravities.
 *
 * Light turns back a distance `c² / g` under a uniform pull, and a static
 * observer that far above a Schwarzschild horizon feels exactly that pull, so
 * the two agree when the turn is twice the hole's radius. The identity holds
 * at every strength, each naming a hole of its own mass; the Sun's is the one
 * the slider marks.
 */
export const HORIZON_GRAVITY = ONE_GRAVITY_TURN / (2 * SOLAR_SCHWARZSCHILD_RADIUS)

/** Where a solar-mass horizon sits on the slider, which its mark is placed at. */
export const HORIZON = gravityTo(HORIZON_GRAVITY)

/** The frame-height slider runs from 2 m to 10²⁶ m. */
const FRAME_LOW = Math.log(2)
const FRAME_HIGH = Math.log(1e26)

export const frameAt = (v: number): number => Math.exp(FRAME_LOW + (FRAME_HIGH - FRAME_LOW) * v)

export const frameTo = (w: number): number => (Math.log(w) - FRAME_LOW) / (FRAME_HIGH - FRAME_LOW)

/** The field-of-view slider runs from a spyglass to wider than the eye. */
const FOV_LOW = Math.log(0.1)
const FOV_HIGH = Math.log(115)

export const fovAt = (v: number): Degrees => asDegrees(Math.exp(FOV_LOW + (FOV_HIGH - FOV_LOW) * v))

export const fovTo = (fov: number): number => (Math.log(fov) - FOV_LOW) / (FOV_HIGH - FOV_LOW)

/**
 * The field of view up a frame of this shape that shows what an eye would
 * see through it, in degrees.
 *
 * A frame covers the angle an eye sees of it, and an eye judges a picture's
 * perspective as natural from about one diagonal away, which is the focal
 * length photography has called normal since the 35 mm frame. So the angle
 * follows the frame's shape, and a wider window earns a narrower one.
 */
export const naturalFov = (aspect: number): Degrees =>
  degreesOf(asRadians(2 * Math.atan(1 / (2 * Math.hypot(aspect, 1)))))

/** How tall the frame is at the focus point, in metres. */
export const frame = (state: Sandbox): number => 2 * state.D * Math.tan(radiansOf(state.fov) / 2)

/** Set the camera distance so that the frame is `w` metres tall. */
export const setFrame = (state: Sandbox, w: number): void => {
  state.D = Math.min(1e26, Math.max(2, w)) / (2 * Math.tan(radiansOf(state.fov) / 2))
}

/** How far the air lets the viewer see with none of it, in metres. */
const SEE_FAR = 400e3

/** How far the air lets the viewer see with all of it, in metres. */
const SEE_NEAR = 2e3

/** How far the air lets the viewer see, in metres. */
export const visibility = (state: Sandbox): number => SEE_FAR * (SEE_NEAR / SEE_FAR) ** state.air

/** Where a visibility sits on the air slider. */
export const airTo = (metres: number): number => Math.log(metres / SEE_FAR) / Math.log(SEE_NEAR / SEE_FAR)

/*
 * The weathers the air slider marks sit at a boundary of the World
 * Meteorological Organization's visibility bands: 20 to 50 km is a very clear
 * day, 4 to 10 km a light haze, 2 to 4 km a mist, and 1 to 2 km the heaviest
 * mist before fog. Fog itself, under 1 km, is past the end of the slider.
 *
 * None of the marks is at 0, which is no air at all: the clearest sky Earth
 * can have reaches about 300 km, which the slider passes within its first
 * twentieth.
 */

/** Where a clear day sits on the air slider, which its mark is placed at. */
export const CLEAR = airTo(30e3)

/** Where a light mist sits on the air slider, which its mark is placed at. */
export const LIGHT_MIST = airTo(10e3)

/** Where a mist sits on the air slider, which its mark is placed at. */
export const MIST = airTo(4e3)

/** Where a heavy mist sits on the air slider, which its mark is placed at. */
export const HEAVY_MIST = airTo(2e3)

/**
 * How fast light is lost to the air per metre, which the shaders take as
 * `uAir`. Zero where there is no air, so the whole haze path is skipped.
 */
export const extinction = (state: Sandbox): number => (state.air > 0 ? 3.9 / visibility(state) : 0)

/** The faintest and the strongest the grid is drawn, as a multiple of the page's own. */
export const GRID_INK = [0.25, 3] as const

/** How strongly the grid is drawn at a position along its slider. */
export const gridInkAt = (at: number): number => GRID_INK[0] * (GRID_INK[1] / GRID_INK[0]) ** at

/** Where a strength sits along the grid's slider. */
export const gridInkTo = (ink: number): number => Math.log(ink / GRID_INK[0]) / Math.log(GRID_INK[1] / GRID_INK[0])

/** Where the strength the page draws the grid at sits along its slider. */
export const GRID_PLAIN = gridInkTo(1)
