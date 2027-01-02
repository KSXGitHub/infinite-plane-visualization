/**
 * What the panel says, worked out from the sandbox state alone.
 *
 * `src/panel.ts` writes these into the elements. They are separated from the
 * writing because the words themselves carry the physics: a hint names the
 * distance light turns back over, and another says why a bend cannot be seen,
 * and both have to be right whatever the panel looks like.
 */

import { H, L } from '../camera.ts'
import type { Say } from '../i18n/say.ts'
import { frame, frameTo, fovTo, gravityTo, heightTo, visibility } from '../scales.ts'
import type { Sandbox } from '../state.ts'
import { STOPS } from '../tour.ts'
import { cardinal } from '../compass.ts'
import { forceOf } from '../wind.ts'
import { deg, dist, gfmt, sig, speed } from '../words.ts'

/** The `data-v` values of the parallel-view buttons. */
export type ViewName = 'iso' | 'under' | 'top' | 'edge'

const VIEW_NAMES: readonly ViewName[] = ['iso', 'under', 'top', 'edge']

export const isViewName = (v: string | undefined): v is ViewName => VIEW_NAMES.some(name => name === v)

/** How far from a view's exact angles still counts as being in that view. */
const EXACT = 0.01

/** The isometric pitch: looking down the body diagonal of a cube. */
export const ISOMETRIC_PITCH = -35.264

/** Whether the setup no longer matches the stop the tour is on. */
export const ownSetup = (state: Sandbox): boolean => {
  const stop = STOPS[state.stop]
  return (
    (stop.s.world ?? 0) !== state.world ||
    (stop.s.b !== undefined && stop.s.b > 0) !== state.b > 0 ||
    (stop.s.g !== undefined && stop.s.g > 0) !== state.g > 0
  )
}

/** The tour note for the setup the sandbox is in. */
export const note = (say: Say, state: Sandbox): { readonly t: string; readonly p: string } =>
  ownSetup(state) ? { t: say.ui.freeTitle, p: say.ui.freeText } : say.stops[state.stop]

/** Whether a sky catalogue is missing or still on its way. */
export interface SkyStatus {
  /** Whether a sky catalogue failed to load. */
  readonly skyFailed: boolean
  /** Whether a catalogue the panel asked for has yet to arrive. */
  readonly skyLoading: boolean
}

/** What the panel shows for one state, before any of it is written. */
export interface Wording {
  /** What the first slider is labelled, which is either height the camera has. */
  readonly sizeLabel: string
  readonly sizeOut: string
  readonly size: number
  /** Whether the height slider's marks are hidden, which they are once it sets the frame height. */
  readonly marksHidden: boolean
  /** How hard the wind blows and what a wind that hard does. */
  readonly windOut: string
  /** The bearing the wind blows from, named as a direction. */
  readonly windFromOut: string
  /** How strongly the grid is drawn, as a multiple of what the page draws it at. */
  readonly gridInkOut: string
  readonly fovOut: string
  readonly fov: number
  /** Whether the field of view is a control the viewer can reach. */
  readonly fovDisabled: boolean
  readonly projOut: string
  readonly gravOut: string
  readonly gravHint: string
  /** Whether gravity is a control the viewer can reach. */
  readonly gravDisabled: boolean
  readonly grav: number
  readonly airOut: string
  readonly skyHint: string
  /** Which parallel view the camera is in, if any. */
  readonly inView: Readonly<Record<ViewName, boolean>>
  /** What the minimise button says, and whether the card is open. */
  readonly minimise: string
  readonly expanded: boolean
  /** What the map's own fold button says, and whether the map is open. */
  readonly mapFold: string
  readonly mapOpen: boolean
  /** What the controls toggle says, and whether the panel is open. */
  readonly controlsToggle: string
  readonly controlsOpen: boolean
  /** What the sphere's own fold button says, and whether the sphere is open. */
  readonly sphereFold: string
  readonly sphereOpen: boolean
  readonly count: string
}

/** How far the bend drops over the frame, in metres. */
const sagOf = (state: Sandbox, g: number): number => (state.D * state.D) / 2 / g

const gravHint = (say: Say, state: Sandbox, g: number, retreated: boolean): string => {
  if (state.world === 1) {
    return say.panel.gravityOnEarth
  }
  if (!g) {
    return say.panel.gravityNone
  }
  const rest =
    !retreated && state.h < H(state)
      ? say.panel.gravityCannotSink
      : retreated && state.pitch < -1 && sagOf(state, g) < frame(state) / 800
        ? say.panel.gravityThinnerThanPixel
        : state.b === 1
          ? say.panel.gravitySideBySide
          : say.panel.gravityUnlimitedTime
  return say.panel.gravityTurnsBack(dist(say, g), rest)
}

const skyHint = (say: Say, state: Sandbox, status: SkyStatus): string => {
  if (status.skyFailed) {
    return say.panel.skyFailed
  }
  if (status.skyLoading) {
    return say.panel.skyLoading
  }
  return state.stars || state.planets || state.galaxies ? say.panel.skyDarkGround : ''
}

export const wording = (say: Say, state: Sandbox, status: SkyStatus): Wording => {
  const retreated = state.b > 0
  const g = L(state)
  const h = H(state)
  const quarter = ((state.yaw % 90) + 90) % 90
  return {
    sizeLabel: retreated ? say.panel.frameHeight : say.panel.eyeHeight,
    sizeOut: retreated ? dist(say, frame(state)) : h < 0 ? say.panel.belowGround(dist(say, -h)) : dist(say, h),
    size: retreated ? frameTo(frame(state)) : heightTo(h),
    marksHidden: retreated,
    windOut: say.panel.windOut(speed(say, state.wind), say.panel[forceOf(state.wind)]),
    windFromOut: say.panel.blowingFrom(deg(say, state.windFrom), say.compass[cardinal(state.windFrom)]),
    gridInkOut: state.grid === 0 ? say.panel.off : `${sig(say, state.gridInk, 2)}×`,
    fovOut: retreated ? '' : deg(say, state.fov),
    fov: fovTo(state.fov),
    fovDisabled: retreated,
    projOut:
      state.b === 1
        ? say.panel.infinite
        : retreated
          ? say.panel.farther(sig(say, 1 / (1 - state.b) ** 2, 3))
          : say.panel.atYourEye,
    gravOut: state.g === 0 ? say.panel.off : g === 0 ? say.panel.paused : gfmt(say, state.g),
    gravHint: gravHint(say, state, g, retreated),
    gravDisabled: state.world === 1,
    grav: gravityTo(state.g),
    airOut: state.air > 0 ? say.panel.visibility(dist(say, visibility(state))) : say.panel.none,
    skyHint: skyHint(say, state, status),
    inView: {
      iso: Math.abs(state.pitch - ISOMETRIC_PITCH) < EXACT && Math.abs(quarter - 45) < EXACT,
      under: Math.abs(state.pitch + ISOMETRIC_PITCH) < EXACT && Math.abs(quarter - 45) < EXACT,
      top: state.pitch === -90,
      edge: state.pitch === 0,
    },
    minimise: state.min ? say.panel.expand : say.panel.minimize,
    expanded: !state.min,
    mapFold: state.mapMin ? say.panel.expand : say.panel.minimize,
    mapOpen: !state.mapMin,
    controlsToggle: state.shut ? say.ui.controls : say.ui.hideControls,
    controlsOpen: !state.shut,
    sphereFold: state.ball ? say.panel.minimize : say.panel.expand,
    sphereOpen: Boolean(state.ball),
    count: say.panel.ofStops(state.stop + 1, STOPS.length),
  }
}
