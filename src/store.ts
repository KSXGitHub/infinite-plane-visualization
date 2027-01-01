/**
 * Where the sandbox is kept between visits.
 *
 * What is kept is the whole sandbox and the language, so a reader who opens
 * the page again finds it as they left it. The tour's own position is part of
 * that, since the note goes with the setup it describes.
 *
 * A stored sandbox is read back field by field. Anything the page did not
 * write is rejected whole rather than in part, because half a setup is a
 * sandbox nobody chose.
 */

import { asDegrees } from './angle.ts'
import { ZOOM_IN, ZOOM_OUT } from './minimap.ts'
import { GRID_INK } from './scales.ts'
import { WIND_TOP } from './wind.ts'
import { readFolded } from './sections.ts'
import { isShareGroup, SHARE_GROUPS, SHARED_BY_DEFAULT, type ShareGroup } from './share.ts'

import { type Flag, initial, isGrid, type Sandbox, type World } from './state.ts'
import { isLang, type Lang } from './i18n/index.ts'
import { STOPS } from './tour.ts'

/**
 * The name the sandbox is stored under.
 *
 * It is reverse-DNS and carries the version of what it holds. Every page
 * opened from a `file:` URL shares one store, whichever directory it sits in,
 * so a short name would read another page's setup as its own, and a name
 * without a version would read an older format as this one.
 */
export const KEY = 'io.github.ksxgithub.infinite-plane-visualization.sandbox.v1'

/** The part of `localStorage` the page uses. */
export interface Shelf {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * A shelf that keeps nothing, which is what a refused browser store becomes.
 *
 * Reaching for `localStorage` throws rather than answering where the browser
 * has storage turned off, and a write throws where its quota is full. The
 * page then runs as it always does and keeps nothing between visits.
 */
const NOTHING: Shelf = {
  getItem: () => null,
  setItem: () => {},
}

/** The sandbox as it is stored, the language it was read in, and what a link would carry. */
export interface Saved {
  readonly state: Sandbox
  readonly lang: Lang
  /**
   * Which groups the share panel's boxes have checked.
   *
   * It is kept for convenience, so that somebody who shares a link the same
   * way every time does not tick the same boxes again. It is not part of the
   * sandbox: a link never carries it, and a visit that arrives on one takes
   * the boxes as they start rather than from the link.
   */
  readonly share: readonly ShareGroup[]
}

/**
 * The part of a stored record a link can carry.
 *
 * A share code holds the sandbox and the language and nothing else, so this is
 * what the encoder is given and what the decoder hands back. Naming it here is
 * what keeps a field that must not travel from travelling: a field added to
 * `Saved` alone cannot reach a link, because the encoder is never offered it.
 */
export type Shareable = Pick<Saved, 'state' | 'lang'>

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const isFlag = (value: unknown): value is Flag => value === 0 || value === 1

const isWorld = (value: unknown): value is World => value === 0 || value === 1 || value === 2

/** The bounds of a field the panel does not bound, which are none. */
const ANY: readonly [number, number] = [-Infinity, Infinity]

/**
 * Each number the sandbox holds, with the range it is read back within.
 *
 * A bound is the one the panel itself keeps to, so a setup read back here is
 * one the panel could have produced. A field the panel leaves alone, such as
 * where the viewer stands, is held only to a number the arithmetic can use.
 */
const NUMBERS = [
  ['x', ...ANY],
  ['z', ...ANY],
  ['h', ...ANY],
  ['yaw', ...ANY],
  ['Fy', ...ANY],
  ['pitch', -90, 90],
  ['fov', 0.1, 115],
  ['b', 0, 1],
  ['D', Number.MIN_VALUE, Infinity],
  ['g', 0, Infinity],
  ['air', 0, 1],
  ['mapZoom', ZOOM_OUT, ZOOM_IN],
  ['gridInk', GRID_INK[0], GRID_INK[1]],
  ['wind', 0, WIND_TOP],
  ['windFrom', 0, 360],
] as const satisfies readonly (readonly [keyof Sandbox, number, number])[]

/** The switches, each of which is stored as the number the shaders are given. */
const FLAGS = [
  'full',
  'eye',
  'ball',
  'stars',
  'planets',
  'galaxies',
  'names',
  'shift',
  'traffic',
  'ships',
  'birds',
  'sea',
  'plants',
  'move',
  'shut',
  'mapMin',
  'min',
  'auto',
] as const satisfies readonly (keyof Sandbox)[]

/** The sandbox a stored object describes, or nothing where it describes none. */
export const takeSandbox = (from: Record<string, unknown>): Sandbox | null => {
  const state = initial()
  for (const [key, low, high] of NUMBERS) {
    const value = from[key]
    if (!isNumber(value) || value < low || value > high) {
      return null
    }
    // Every field read here is a number, and the angles among them are in the
    // degrees the panel writes.
    state[key] = asDegrees(value)
  }
  const { world, stop, folded, grid } = from
  if (!isWorld(world) || !Number.isInteger(stop) || !isNumber(stop) || stop < 0 || stop >= STOPS.length) {
    return null
  }
  if (typeof folded !== 'string' || readFolded(folded) === null) {
    return null
  }
  if (!isGrid(grid)) {
    return null
  }
  state.grid = grid
  state.world = world
  state.stop = stop
  state.folded = folded
  for (const key of FLAGS) {
    const value = from[key]
    if (!isFlag(value)) {
      return null
    }
    state[key] = value
  }
  return state
}

/**
 * Which groups a stored share choice names, or the groups a first visit starts
 * with where it names none.
 *
 * A sandbox is rejected whole where any field of it fails, because half a
 * setup is a sandbox nobody chose. This one falls back on its own instead: the
 * groups a first visit starts with are a choice somebody could have made, and
 * a share panel is no reason to throw a stored sandbox away.
 */
const takeShare = (value: unknown): readonly ShareGroup[] =>
  Array.isArray(value) && value.every(isShareGroup)
    ? [...new Set<ShareGroup>(value)]
    : SHARE_GROUPS.filter(group => SHARED_BY_DEFAULT.has(group))

/** What a stored string describes, or nothing where it describes no sandbox. */
export const parse = (text: string | null): Saved | null => {
  if (text === null) {
    return null
  }
  let read: unknown
  try {
    read = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof read !== 'object' || read === null) {
    return null
  }
  const from: Record<string, unknown> = { ...read }
  const lang = from.lang
  if (typeof lang !== 'string' || !isLang(lang)) {
    return null
  }
  const nested = from.state
  if (typeof nested !== 'object' || nested === null) {
    return null
  }
  const state = takeSandbox({ ...nested })
  return state === null ? null : { state, lang, share: takeShare(from.share) }
}

/** What a sandbox is stored as. */
export const written = (saved: Saved): string => JSON.stringify(saved)

/**
 * The sandbox the shelf holds, or nothing where it holds none.
 *
 * A browser that gave the page a shelf may still refuse a read of it, so a
 * refused read leaves the visit to start fresh rather than to fail.
 */
export const load = (shelf: Shelf): Saved | null => {
  try {
    return parse(shelf.getItem(KEY))
  } catch {
    return null
  }
}

/** Store a sandbox, where the browser allows it. */
export const save = (shelf: Shelf, text: string): void => {
  try {
    shelf.setItem(KEY, text)
  } catch {
    // A refused write is one the page goes on without.
  }
}

/**
 * A shelf that keeps what is put on it only while the page is open.
 *
 * This is what a visit opened from a share link is given, so that the setup it
 * arrived with, and whatever the reader does to it, is kept away from the
 * browser's own store. Nothing written here survives a reload, which is the
 * point: the link is what the visit is, and the reader's own sandbox from
 * their last visit is left as they left it.
 */
export const passing = (): Shelf => {
  const held = new Map<string, string>()
  return {
    getItem: key => held.get(key) ?? null,
    setItem: (key, value) => {
      held.set(key, value)
    },
  }
}

/**
 * Where a visit keeps what it does, which depends on how it arrived.
 *
 * A visit that arrived on a share link keeps it only while the page is open,
 * so that the reader's own sandbox from their last visit is still there when
 * they next open the page without a link.
 */
export const shelfFor = (fromLink: boolean): Shelf => (fromLink ? passing() : shelf())

/** The browser's own shelf, or one that keeps nothing where it refuses. */
export const shelf = (): Shelf => {
  try {
    return window.localStorage
  } catch {
    return NOTHING
  }
}
