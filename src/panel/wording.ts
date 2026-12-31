/**
 * What the panel says, worked out from the sandbox state alone.
 *
 * `src/panel.ts` writes these into the elements. They are separated from the
 * writing because the words themselves carry the physics: a hint names the
 * distance light turns back over, and another says why a bend cannot be seen,
 * and both have to be right whatever the panel looks like.
 */

import { H, L } from '../camera.ts'
import { frame, frameTo, fovTo, gravityTo, heightTo, visibility } from '../scales.ts'
import type { Sandbox } from '../state.ts'
import { STOPS } from '../tour.ts'
import { deg, dist, gfmt, sig } from '../words.ts'

/** The `data-v` values of the parallel-view buttons. */
export type ViewName = 'iso' | 'under' | 'top' | 'edge'

const VIEW_NAMES: readonly ViewName[] = ['iso', 'under', 'top', 'edge']

export const isViewName = (v: string | undefined): v is ViewName => VIEW_NAMES.some(name => name === v)

/** How far from a view's exact angles still counts as being in that view. */
const EXACT = 0.01

/** The isometric pitch: looking down the body diagonal of a cube. */
export const ISOMETRIC_PITCH = -35.264

/** What the note says once the setup no longer matches any stop. */
export const FREE = {
  t: 'Exploring on your own',
  p: 'You have changed the setup, so the tour note is hidden. Press Next or Back to return to the tour.',
}

/** The tour note for the setup the sandbox is in. */
export const note = (state: Sandbox): { readonly t: string; readonly p: string } => {
  const stop = STOPS[state.stop]
  const own =
    (stop.s.world ?? 0) !== state.world ||
    (stop.s.b !== undefined && stop.s.b > 0) !== state.b > 0 ||
    (stop.s.g !== undefined && stop.s.g > 0) !== state.g > 0
  return own ? FREE : stop
}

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
  /** Whether the mark showing the ground on the height slider is hidden. */
  readonly groundHidden: boolean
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
  readonly count: string
}

/** How far the bend drops over the frame, in metres. */
const sagOf = (state: Sandbox, g: number): number => (state.D * state.D) / 2 / g

const gravHint = (state: Sandbox, g: number, retreated: boolean): string => {
  if (state.world === 1) {
    return 'Paused: only works on the plane.'
  }
  if (!g) {
    return 'Uniform gravity over the whole plane, with unlimited time for light to arrive.'
  }
  const rest =
    !retreated && state.h < H(state)
      ? 'You cannot sink deeper than this: further down, light can no longer climb.'
      : retreated && state.pitch < -1 && sagOf(state, g) < frame(state) / 800
        ? 'Across this view the bend is thinner than a pixel. Raise the strength or the frame height to see it.'
        : state.b === 1
          ? 'Sight lines start side by side, then each one falls.'
          : 'Light has had unlimited time to arrive.'
  return `Light turns back over about ${dist(g)}. ${rest}`
}

const skyHint = (state: Sandbox, status: SkyStatus): string => {
  if (status.skyFailed) {
    return 'A sky catalogue could not be loaded. Reload the page to try again.'
  }
  if (status.skyLoading) {
    return 'Loading the catalogues…'
  }
  return state.stars || state.planets || state.galaxies
    ? 'Ground far from the Sun is dark. Turn all three off for a bright, bare grid.'
    : ''
}

export const wording = (state: Sandbox, status: SkyStatus): Wording => {
  const retreated = state.b > 0
  const g = L(state)
  const h = H(state)
  const quarter = ((state.yaw % 90) + 90) % 90
  return {
    sizeLabel: retreated ? 'Frame height' : 'Eye height',
    sizeOut: retreated ? dist(frame(state)) : h < 0 ? `${dist(-h)} below ground` : dist(h),
    size: retreated ? frameTo(frame(state)) : heightTo(h),
    groundHidden: retreated,
    fovOut: retreated ? '' : deg(state.fov),
    fov: fovTo(state.fov),
    fovDisabled: retreated,
    projOut: state.b === 1 ? 'infinite' : retreated ? `${sig(1 / (1 - state.b) ** 2, 3)}× farther` : 'at your eye',
    gravOut: state.g === 0 ? 'off' : g === 0 ? 'paused' : gfmt(state.g),
    gravHint: gravHint(state, g, retreated),
    gravDisabled: state.world === 1,
    grav: gravityTo(state.g),
    airOut: state.air > 0 ? `visibility ${dist(visibility(state))}` : 'none',
    skyHint: skyHint(state, status),
    inView: {
      iso: Math.abs(state.pitch - ISOMETRIC_PITCH) < EXACT && Math.abs(quarter - 45) < EXACT,
      under: Math.abs(state.pitch + ISOMETRIC_PITCH) < EXACT && Math.abs(quarter - 45) < EXACT,
      top: state.pitch === -90,
      edge: state.pitch === 0,
    },
    minimise: state.min ? 'Expand' : 'Minimize',
    expanded: !state.min,
    count: `${state.stop + 1} of ${STOPS.length}`,
  }
}
