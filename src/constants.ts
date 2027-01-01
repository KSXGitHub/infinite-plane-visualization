/**
 * The numbers the whole scene is measured against.
 *
 * Every distance is in metres and every time in seconds, on the CPU and in the
 * shaders alike.
 */

/** Earth's radius, which the round-world pane and the dip of its horizon use. */
export const EARTH_RADIUS = 6371000

/** A light-year. The sky catalogues are in light-years and millions of them. */
export const LIGHT_YEAR = 9.4607e15

/**
 * Where light turns back under one standard gravity: c² / 9.80665.
 *
 * Falling light follows a circle centred this far below the ground, so the
 * strength of gravity reaches the shaders as this distance rather than as an
 * acceleration.
 */
export const ONE_GRAVITY_TURN = 9.1646e15

/**
 * The Schwarzschild radius of a black hole of the Sun's mass, in metres.
 *
 * 2GM/c² with the nominal solar mass parameter GM = 1.32712440018e20 m³/s²,
 * which is measured far more precisely than G and the mass apart.
 */
export const SOLAR_SCHWARZSCHILD_RADIUS = 2953.25

/** The astronomical unit, which the planets' positions are reported in. */
export const AU = 1.495978707e11

/**
 * The scale height of the air: the height over which its density falls by a
 * factor of e. `src/shaders/common.glsl` carries the same one for the GPU.
 */
export const SCALE_HEIGHT = 8400

/**
 * How tall a standing adult is, in metres.
 *
 * The sandbox opens at this height and the people on the plane are built to
 * it, which is what makes the horizon touch the top of every head.
 */
export const STANDING_HEIGHT = 1.7

/** Degrees to radians, for the angles the controls are written in. */
export const RADIANS = Math.PI / 180

/** The painted square on the ground, as the four corners the overlay traces. */
export const SQUARE: readonly (readonly [x: number, z: number])[] = [
  [-1, 13],
  [9, 13],
  [9, 23],
  [-1, 23],
]
