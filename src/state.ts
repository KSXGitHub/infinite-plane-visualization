/**
 * What the sandbox is currently showing.
 *
 * One object holds it all, and every other module reads it rather than keeping
 * a copy. The field names are the ones the formulas and the shaders use, so
 * that a line of TypeScript and the GLSL beside it can be read against each
 * other.
 *
 * The camera is in one of two arrangements. With `b` at 0 the viewer stands on
 * the plane at eye height `h`, looking along `yaw` and `pitch`. With `b` above
 * 0 the camera has retreated from a focus point, `D` away, and `b` at 1 is
 * parallel projection exactly.
 */

import { asDegrees, type Degrees } from './angle.ts'
import { STANDING_HEIGHT } from './constants.ts'
import { GENTLE_BREEZE, PREVAILING } from './wind.ts'

/** A switch the panel offers, as the number the shaders are given. */
export type Flag = 0 | 1

/** Which ground the panes show: the plane, Earth, or one of each. */
export type World = 0 | 1 | 2

/**
 * What the grid on the ground draws: nothing, its lines, its squares, or both.
 *
 * The grid is one pattern at every decade of size, from centimetres out, so
 * the lines and the shaded squares are drawn from the same decades and the
 * choice is which of the two reaches the pixel.
 */
export type Grid = 0 | 1 | 2 | 3

/** Whether a number is one of the grids the page draws. */
export const isGrid = (value: unknown): value is Grid => value === 0 || value === 1 || value === 2 || value === 3

export interface Sandbox {
  /** Where the viewer stands, in metres east and north of where they started. */
  x: number
  z: number
  /** Eye height in metres. Negative is below the ground, which is allowed. */
  h: number
  /** Where the viewer is looking, in degrees. */
  yaw: Degrees
  pitch: Degrees
  /** The vertical field of view in degrees, which only a standing eye uses. */
  fov: Degrees
  /** How far the camera has retreated: 0 at the eye, 1 parallel projection. */
  b: number
  /** The distance from the focus point to the camera, in metres. */
  D: number
  /** The height of the focus point, in metres. */
  Fy: number
  world: World
  /** What the grid on the ground draws. */
  grid: Grid
  /**
   * Whether every pixel is drawn whatever the frames cost.
   *
   * Left off, how many pixels are drawn follows how late the frames arrive,
   * which is what keeps a weak driver at a useful rate.
   */
  full: Flag
  /** How hard the wind blows, in metres a second. */
  wind: number
  /** The bearing the wind blows from, in degrees clockwise from north. */
  windFrom: Degrees
  /** How strongly the grid is drawn, as a multiple of what the page draws it at. */
  gridInk: number
  /** Gravity in multiples of one standard gravity, 0 for straight light. */
  g: number
  /** How much air there is, from 0 to 1. */
  air: number
  /** Which tour stop the note is showing. */
  stop: number
  eye: Flag
  ball: Flag
  stars: Flag
  planets: Flag
  galaxies: Flag
  names: Flag
  shift: Flag
  traffic: Flag
  ships: Flag
  birds: Flag
  sea: Flag
  plants: Flag
  move: Flag
  /** Whether the controls panel is shut, leaving the frame its whole width. */
  shut: Flag
  /** Which of the controls panel's sections are folded, as `sections.ts` writes them. */
  folded: string
  /** How far the map in the corner is zoomed, each step halving what it covers. */
  mapZoom: number
  /** Whether the map in the corner is folded down to its button. */
  mapMin: Flag
  /** Whether the tour note is folded down to its title. */
  min: Flag
  /** Whether a tour stop switched the names on, so that leaving it switches them off. */
  auto: Flag
}

/** Where the sandbox opens: standing on the plane, looking a little down. */
export const initial = (): Sandbox => ({
  x: 0,
  z: 0,
  h: STANDING_HEIGHT,
  yaw: asDegrees(8),
  pitch: asDegrees(-6),
  fov: asDegrees(65),
  b: 0,
  D: 1,
  Fy: 0,
  world: 0,
  grid: 3,
  gridInk: 1,
  full: 0,
  wind: GENTLE_BREEZE,
  windFrom: PREVAILING,
  g: 0,
  air: 0,
  stop: 0,
  eye: 1,
  ball: 1,
  stars: 1,
  planets: 1,
  galaxies: 1,
  names: 0,
  shift: 1,
  traffic: 1,
  ships: 1,
  birds: 1,
  sea: 1,
  plants: 1,
  move: 1,
  shut: 0,
  folded: '',
  mapZoom: 0,
  mapMin: 0,
  min: 0,
  auto: 0,
})

/**
 * A setup the sandbox can be put into, with its angles as plain numbers.
 *
 * A tour stop and a test each name the few fields they care about and leave
 * the rest, and each writes an angle out as the count of degrees it is rather
 * than carrying one in from somewhere that already knows the unit. So a setup
 * is written in plain numbers, and `setup` is where they are taken as degrees.
 */
export type Setup = { readonly [K in keyof Sandbox]?: Sandbox[K] extends Degrees ? number : Sandbox[K] }

/** A setup as the sandbox's own fields. */
export const setup = (fields: Setup): Partial<Sandbox> => fields as Partial<Sandbox>

/** The switches the life and the sky read, which `life.ts` is handed whole. */
export type Shown = Pick<
  Sandbox,
  'traffic' | 'ships' | 'birds' | 'sea' | 'plants' | 'move' | 'stars' | 'planets' | 'galaxies'
>

/** Turn a checkbox into the number the state and the shaders hold. */
export const flag = (on: boolean): Flag => (on ? 1 : 0)
