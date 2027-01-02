/**
 * The control panel: the elements, what they say, and what they do.
 *
 * Every control writes straight into the sandbox state and asks for a redraw.
 * Reading goes the other way: `refresh` puts the state back into the panel
 * after each frame, because moving with the keys or travelling to a tour stop
 * changes values the panel shows.
 *
 * A slider being dragged is left alone, since writing its own value back would
 * fight the drag.
 */

import { asDegrees } from './angle.ts'
import {
  CLEAR,
  frame,
  frameAt,
  fovAt,
  fovTo,
  gravityAt,
  HEAVY_MIST,
  heightAt,
  LIGHT_MIST,
  MIST,
  naturalFov,
  offGround,
  ON_GROUND,
  GRID_PLAIN,
  gridInkAt,
  gridInkTo,
  HORIZON,
  HORIZON_GRAVITY,
  ONE_G,
  setFrame,
  STANDING,
} from './scales.ts'
import { latch, setB } from './camera.ts'
import { STANDING_HEIGHT } from './constants.ts'
import { type Cardinal, CARDINALS } from './compass.ts'
import { clampZoom } from './minimap.ts'
import { bindWindCompass, showWindCompass, type WindCompassPieces } from './windcompass.ts'
import { FRESH_BREEZE, GENTLE_BREEZE, STORM, STRONG_GALE, WIND_TOP } from './wind.ts'
import { type Fold, readFolded, type Section, SECTIONS, writeFolded } from './sections.ts'
import { type Flag, flag, isGrid, type Sandbox, type World } from './state.ts'
import { SHARE_GROUPS } from './share.ts'
import { SQUARE_VIEW } from './world.ts'
import type { PicturePieces } from './picturing.ts'
import type { SharePieces } from './sharing.ts'
import type { ViewingPieces } from './viewing.ts'
import { applySay } from './i18n/apply.ts'
import { isLang, type Lang } from './i18n/index.ts'
import type { Say } from './i18n/say.ts'
import { isViewName, ISOMETRIC_PITCH, note, type SkyStatus, type ViewName, wording } from './panel/wording.ts'

export { ISOMETRIC_PITCH, note, type ViewName } from './panel/wording.ts'

/** The fields of the sandbox a checkbox sets. */
type FlagKey = { [K in keyof Sandbox]: Sandbox[K] extends Flag ? K : never }[keyof Sandbox]

const isWorld = (n: number): n is World => n === 0 || n === 1 || n === 2

/** The id of the wind compass's label for each direction. */
const WIND_LABELS: Readonly<Record<Cardinal, string>> = { north: 'wfn', east: 'wfe', south: 'wfs', west: 'wfw' }

/** The button a click landed on, or nothing where it landed beside one. */
const buttonOf = (e: Event): HTMLElement | null => (e.target instanceof Element ? e.target.closest('button') : null)

export interface Panel {
  readonly sizeLabel: HTMLElement
  readonly size: HTMLInputElement
  readonly sizeOut: HTMLOutputElement
  readonly heightMarks: HTMLElement
  readonly groundMark: HTMLButtonElement
  readonly standingMark: HTMLButtonElement
  readonly clearMark: HTMLButtonElement
  readonly lightMistMark: HTMLButtonElement
  readonly mistMark: HTMLButtonElement
  readonly heavyMistMark: HTMLButtonElement
  readonly fov: HTMLInputElement
  readonly fovOut: HTMLOutputElement
  readonly proj: HTMLInputElement
  readonly projOut: HTMLOutputElement
  readonly grav: HTMLInputElement
  readonly gravOut: HTMLOutputElement
  readonly gravHint: HTMLElement
  readonly oneG: HTMLButtonElement
  readonly horizonMark: HTMLButtonElement
  /** The panel's sections, each of which folds on its own. */
  readonly sections: ReadonlyMap<Section, HTMLDetailsElement>
  readonly air: HTMLInputElement
  readonly airOut: HTMLOutputElement
  readonly world: HTMLElement
  readonly wind: HTMLInputElement
  readonly windOut: HTMLOutputElement
  readonly windMarks: HTMLElement
  readonly breezeMark: HTMLButtonElement
  readonly freshMark: HTMLButtonElement
  readonly galeMark: HTMLButtonElement
  readonly stormMark: HTMLButtonElement
  readonly windFromOut: HTMLOutputElement
  /** The compass the bearing the wind blows from is set on. */
  readonly windCompass: WindCompassPieces
  readonly grid: HTMLElement
  readonly gridInk: HTMLInputElement
  readonly gridInkOut: HTMLOutputElement
  readonly gridPlain: HTMLButtonElement
  readonly views: HTMLElement
  readonly langs: HTMLElement
  /** The menu the language buttons sit in, which closes once one is chosen. */
  readonly pick: HTMLDetailsElement
  readonly skyHint: HTMLElement
  readonly ballBox: HTMLElement
  readonly stage: HTMLElement
  readonly read: HTMLElement
  /** The row of the page's own chrome, which stands in the readings' band. */
  readonly chrome: HTMLElement
  /** The tool bar, which floats over the frame just above the readings' band. */
  readonly tools: HTMLElement
  readonly card: HTMLElement
  readonly minimise: HTMLButtonElement
  /** The frame the plane is drawn in, whose shape sets the natural field of view. */
  readonly frame: HTMLCanvasElement
  readonly naturalMark: HTMLButtonElement
  /** The map in the corner, its fold button, and the box holding both. */
  readonly mapBox: HTMLElement
  readonly mapFold: HTMLButtonElement
  /** The sphere of view's own fold button. */
  readonly sphereFold: HTMLButtonElement
  readonly mapIn: HTMLButtonElement
  readonly mapOut: HTMLButtonElement
  readonly map: HTMLCanvasElement
  readonly title: HTMLElement
  readonly note: HTMLElement
  readonly count: HTMLElement
  readonly next: HTMLButtonElement
  readonly prev: HTMLButtonElement
  readonly close: HTMLButtonElement
  readonly open: HTMLButtonElement
  readonly perf: HTMLElement
  readonly r1: HTMLElement
  readonly r2: HTMLElement
  /** The overlay switches and the life and sky switches, by the field they set. */
  readonly checks: ReadonlyMap<FlagKey, HTMLInputElement>
  /** The two buttons that take more of the screen than a page usually has. */
  readonly viewing: ViewingPieces
  /** The button that takes a picture of the frame. */
  readonly picture: HTMLButtonElement
  /** The dialog the picture is shown in once it has been taken. */
  readonly pictures: PicturePieces
  /** The share dialog, whose boxes say what a link carries. */
  readonly share: SharePieces
  /** Where the panel says what this visit was opened from, where it was a link. */
  readonly visit: HTMLElement
}

/** Which checkbox sets which field of the sandbox. */
const CHECKS: readonly (readonly [string, FlagKey])[] = [
  ['dfull', 'full'],
  ['oeye', 'eye'],
  ['kstars', 'stars'],
  ['kplanets', 'planets'],
  ['kgalaxies', 'galaxies'],
  ['knames', 'names'],
  ['kshift', 'shift'],
  ['ktraffic', 'traffic'],
  ['kships', 'ships'],
  ['kbirds', 'birds'],
  ['ksea', 'sea'],
  ['kplants', 'plants'],
  ['kmove', 'move'],
]

const byId = (doc: Document, id: string): HTMLElement => {
  const found = doc.getElementById(id)
  if (!found) {
    throw new Error(`the page has no element with the id ${id}`)
  }
  return found
}

const inputById = (doc: Document, id: string): HTMLInputElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLInputElement)) {
    throw new Error(`the element ${id} is not an input`)
  }
  return found
}

/**
 * The element of that id, whatever kind it is.
 *
 * An SVG element is not an `HTMLElement`, so a shape of the page is read
 * through `shapeById` rather than through `byId`.
 */
const shapeById = (doc: Document, id: string): Element => {
  const found: Element | null = doc.getElementById(id)
  if (!found) {
    throw new Error(`the page has no element with the id ${id}`)
  }
  return found
}

const buttonById = (doc: Document, id: string): HTMLButtonElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLButtonElement)) {
    throw new Error(`the element ${id} is not a button`)
  }
  return found
}

/**
 * Where a mark sits along a slider, as a CSS length.
 *
 * It lines up with the middle of the thumb at that position, which the
 * thumb's own radius holds 11px in from each end of the track.
 */
const markAt = (at: number): string => `calc(11px + (100% - 22px)*${at})`

/** How wide the frame is drawn, as a multiple of its height. */
const frameAspect = (panel: Panel): number => panel.frame.clientWidth / Math.max(1, panel.frame.clientHeight)

/** Name a button that carries an icon rather than a word. */
const label = (button: HTMLButtonElement, text: string): void => {
  button.setAttribute('aria-label', text)
  button.title = text
}

const dialogById = (doc: Document, id: string): HTMLDialogElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLDialogElement)) {
    throw new Error(`the element ${id} is not a dialog`)
  }
  return found
}

const imageById = (doc: Document, id: string): HTMLImageElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLImageElement)) {
    throw new Error(`the element ${id} is not an image`)
  }
  return found
}

const linkById = (doc: Document, id: string): HTMLAnchorElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLAnchorElement)) {
    throw new Error(`the element ${id} is not a link`)
  }
  return found
}

const canvasById = (doc: Document, id: string): HTMLCanvasElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLCanvasElement)) {
    throw new Error(`the element ${id} is not a canvas`)
  }
  return found
}

const detailsById = (doc: Document, id: string): HTMLDetailsElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLDetailsElement)) {
    throw new Error(`the element ${id} is not a details`)
  }
  return found
}

const outputById = (doc: Document, id: string): HTMLOutputElement => {
  const found = byId(doc, id)
  if (!(found instanceof HTMLOutputElement)) {
    throw new Error(`the element ${id} is not an output`)
  }
  return found
}

/** Find every control the panel drives. */
export const findPanel = (doc: Document): Panel => {
  const checks = new Map<FlagKey, HTMLInputElement>()
  for (const [id, key] of CHECKS) {
    checks.set(key, inputById(doc, id))
  }
  return {
    viewing: {
      fill: buttonById(doc, 'fill'),
      immerse: buttonById(doc, 'immerse'),
    },
    picture: buttonById(doc, 'shot'),
    pictures: {
      dialog: dialogById(doc, 'picturebox'),
      close: buttonById(doc, 'pictureclose'),
      shown: imageById(doc, 'pictureshown'),
      copy: buttonById(doc, 'picturecopy'),
      save: buttonById(doc, 'picturesave'),
      tab: linkById(doc, 'pictureopen'),
      note: byId(doc, 'picturenote'),
    },
    share: {
      show: buttonById(doc, 'setupask'),
      dialog: dialogById(doc, 'setupbox'),
      close: buttonById(doc, 'setupclose'),
      boxes: new Map(SHARE_GROUPS.map(group => [group, inputById(doc, `k${group}`)])),
      copy: buttonById(doc, 'setupcopy'),
      note: byId(doc, 'setupnote'),
      link: inputById(doc, 'setuplink'),
    },
    visit: byId(doc, 'visit'),
    sizeLabel: byId(doc, 'sizel'),
    size: inputById(doc, 'size'),
    sizeOut: outputById(doc, 'sizeo'),
    heightMarks: byId(doc, 'gm'),
    groundMark: buttonById(doc, 'gmg'),
    standingMark: buttonById(doc, 'gms'),
    clearMark: buttonById(doc, 'amc'),
    lightMistMark: buttonById(doc, 'aml'),
    mistMark: buttonById(doc, 'amm'),
    heavyMistMark: buttonById(doc, 'amh'),
    fov: inputById(doc, 'fov'),
    fovOut: outputById(doc, 'fovo'),
    proj: inputById(doc, 'proj'),
    projOut: outputById(doc, 'projo'),
    grav: inputById(doc, 'grav'),
    gravOut: outputById(doc, 'gravo'),
    gravHint: byId(doc, 'gravh'),
    oneG: buttonById(doc, 'g1'),
    horizonMark: buttonById(doc, 'gbh'),
    sections: new Map(SECTIONS.map(name => [name, detailsById(doc, `s-${name}`)])),
    air: inputById(doc, 'air'),
    airOut: outputById(doc, 'airo'),
    world: byId(doc, 'world'),
    wind: inputById(doc, 'wind'),
    windOut: outputById(doc, 'windo'),
    windMarks: byId(doc, 'wm'),
    breezeMark: buttonById(doc, 'wmb'),
    freshMark: buttonById(doc, 'wmf'),
    galeMark: buttonById(doc, 'wmg'),
    stormMark: buttonById(doc, 'wms'),
    windFromOut: outputById(doc, 'wfromo'),
    windCompass: {
      range: inputById(doc, 'wfrom'),
      compass: byId(doc, 'wfc'),
      labels: new Map(CARDINALS.map(which => [which, buttonById(doc, WIND_LABELS[which])])),
      arrow: shapeById(doc, 'wfarrow'),
    },
    grid: byId(doc, 'grid'),
    gridInk: inputById(doc, 'gink'),
    gridInkOut: outputById(doc, 'ginko'),
    gridPlain: buttonById(doc, 'ginkp'),
    views: byId(doc, 'views'),
    langs: byId(doc, 'langs'),
    pick: detailsById(doc, 'pick'),
    skyHint: byId(doc, 'skyh'),
    ballBox: byId(doc, 'ballbox'),
    stage: byId(doc, 'stage'),
    read: byId(doc, 'read'),
    chrome: byId(doc, 'chrome'),
    tools: byId(doc, 'tools'),
    card: byId(doc, 'card'),
    minimise: buttonById(doc, 'tmin'),
    frame: canvasById(doc, 'gl'),
    naturalMark: buttonById(doc, 'fvn'),
    mapBox: byId(doc, 'minibox'),
    mapFold: buttonById(doc, 'mmin'),
    sphereFold: buttonById(doc, 'bmin'),
    mapIn: buttonById(doc, 'mzin'),
    mapOut: buttonById(doc, 'mzout'),
    map: canvasById(doc, 'mini'),
    title: byId(doc, 'st'),
    note: byId(doc, 'sp'),
    count: byId(doc, 'sn'),
    next: buttonById(doc, 'next'),
    prev: buttonById(doc, 'prev'),
    close: buttonById(doc, 'close'),
    open: buttonById(doc, 'open'),
    perf: byId(doc, 'perf'),
    r1: byId(doc, 'r1'),
    r2: byId(doc, 'r2'),
    checks,
  }
}

/** What a frame's refresh needs beyond the state itself. */
export interface Status extends SkyStatus {
  /** Whether a slider is being dragged, whose value is left alone. */
  readonly dragging: boolean
  /** Which language the panel is set to, which is not always the one spoken. */
  readonly lang: Lang
}

/**
 * Write the whole page's labels in one language.
 *
 * The document's own language is set with them, so a screen reader and the
 * browser's own text handling follow the words.
 */
export const speak = (doc: Document, say: Say): void => {
  doc.documentElement.lang = say.tag
  doc.title = say.ui.title
  applySay(doc, say)
}

/** Put the state back into the panel. */
export const refresh = (panel: Panel, words: Say, state: Sandbox, status: Status): void => {
  const doc = panel.size.ownerDocument
  const say = wording(words, state, status)
  const set = (input: HTMLInputElement, v: number): void => {
    if (doc.activeElement !== input || !status.dragging) {
      input.value = String(v)
    }
  }

  panel.sizeLabel.textContent = say.sizeLabel
  panel.sizeOut.value = say.sizeOut
  set(panel.size, say.size)
  panel.heightMarks.style.visibility = say.marksHidden ? 'hidden' : ''
  panel.naturalMark.style.left = markAt(fovTo(naturalFov(frameAspect(panel))))

  panel.fovOut.value = say.fovOut
  panel.fov.disabled = say.fovDisabled
  set(panel.fov, say.fov)

  panel.projOut.value = say.projOut
  set(panel.proj, state.b)

  panel.gravOut.value = say.gravOut
  panel.grav.disabled = panel.oneG.disabled = panel.horizonMark.disabled = say.gravDisabled
  set(panel.grav, say.grav)
  panel.gravHint.textContent = say.gravHint

  panel.airOut.value = say.airOut
  set(panel.air, state.air)

  panel.windOut.value = say.windOut
  set(panel.wind, state.wind / WIND_TOP)
  panel.windFromOut.value = say.windFromOut
  set(panel.windCompass.range, state.windFrom)
  showWindCompass(panel.windCompass, state, say.windFromOut)
  for (const b of panel.grid.querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.v) === state.grid))
  }
  panel.gridInkOut.value = say.gridInkOut
  set(panel.gridInk, gridInkTo(state.gridInk))
  panel.gridInk.disabled = state.grid === 0
  panel.gridPlain.disabled = state.grid === 0
  for (const b of panel.world.querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.v) === state.world))
  }
  for (const b of panel.langs.querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.l === status.lang))
  }
  for (const b of panel.views.querySelectorAll('button')) {
    const name = b.dataset.v
    b.setAttribute('aria-pressed', String(state.b === 1 && isViewName(name) && say.inView[name]))
  }
  for (const [key, input] of panel.checks) {
    input.checked = Boolean(state[key])
  }

  panel.skyHint.textContent = say.skyHint
  // How tall the readings' band is, how wide the row of chrome in it has come
  // out, and how tall the tool bar over it is. These are what the controls
  // above the band are held by and what the readings leave room for. All
  // three are measured rather than written down: the band grows as a reading
  // wraps, and either row loses a button wherever the browser will not do
  // what it asks for.
  panel.stage.style.setProperty('--rb', `${panel.read.offsetHeight}px`)
  panel.stage.style.setProperty('--rw', `${panel.chrome.offsetWidth}px`)
  panel.stage.style.setProperty('--tb', `${panel.tools.offsetHeight}px`)

  panel.card.ownerDocument.body.classList.toggle('shut', Boolean(state.shut))
  label(panel.open, say.controlsToggle)
  panel.open.setAttribute('aria-pressed', String(say.controlsOpen))
  // A stored list the panel cannot read leaves every section as it is drawn,
  // which is open, rather than folding the whole panel away.
  const folded = readFolded(state.folded) ?? new Set<Fold>()
  for (const [name, section] of panel.sections) {
    section.open = !folded.has(name)
  }
  panel.card.classList.toggle('min', Boolean(state.min))
  panel.mapBox.classList.toggle('min', Boolean(state.mapMin))
  label(panel.mapFold, say.mapFold)
  panel.mapFold.setAttribute('aria-expanded', String(say.mapOpen))
  panel.ballBox.classList.toggle('min', !state.ball)
  label(panel.sphereFold, say.sphereFold)
  panel.sphereFold.setAttribute('aria-expanded', String(say.sphereOpen))
  label(panel.minimise, say.minimise)
  panel.minimise.setAttribute('aria-expanded', String(say.expanded))
  const q = note(words, state)
  if (panel.title.textContent !== q.t) {
    panel.title.textContent = q.t
    panel.note.textContent = q.p
  }
  panel.count.textContent = say.count
}

/**
 * Put the camera into one of the parallel views.
 *
 * A standing eye first retreats to a focus point: the square where the viewer
 * is near it, and whatever is in front of them where they are not.
 */
export const toView = (state: Sandbox, v: ViewName): void => {
  if (state.b === 0) {
    if (Math.abs(state.h) > 2e3 || Math.hypot(state.x, state.z) > 500) {
      latch(state)
    } else {
      Object.assign(state, SQUARE_VIEW, { D: 70 })
    }
  }
  if (state.fov < 20 || state.fov > 80) {
    const w = frame(state)
    state.fov = asDegrees(50)
    setFrame(state, Math.max(w, 20))
  }
  state.b = 1
  if (v === 'iso') {
    state.yaw = asDegrees(45)
    state.pitch = asDegrees(ISOMETRIC_PITCH)
  }
  if (v === 'under') {
    state.yaw = asDegrees(45)
    state.pitch = asDegrees(-ISOMETRIC_PITCH)
  }
  if (v === 'top') {
    state.yaw = asDegrees(0)
    state.pitch = asDegrees(-90)
  }
  if (v === 'edge') {
    state.yaw = asDegrees(0)
    state.pitch = asDegrees(0)
    state.Fy = 0
  }
}

/** What the panel asks the rest of the page to do. */
export interface Handlers {
  /** Something changed and the frame has to be drawn again. */
  readonly dirty: () => void
  /** A control was touched, so a travelling camera stops where it is. */
  readonly halt: () => void
  /** Go to a tour stop, counted from the one showing. */
  readonly go: (index: number) => void
  /** Whether a slider is being dragged, which `refresh` is told about. */
  readonly dragging: () => boolean
  /** Put the state back into the panel now. */
  readonly refresh: () => void
  /** The viewer chose a language. */
  readonly speak: (lang: Lang) => void
}

/** Wire every control to the state. */
export const bindPanel = (panel: Panel, state: Sandbox, on: Handlers): void => {
  const slider = (input: HTMLInputElement, fn: (v: number) => void): void => {
    input.addEventListener('input', () => {
      on.halt()
      fn(Number(input.value))
      on.dirty()
    })
  }
  slider(panel.size, v => {
    if (state.b) {
      setFrame(state, frameAt(v))
    } else {
      state.h = offGround(heightAt(v))
    }
  })
  slider(panel.fov, v => {
    state.fov = fovAt(v)
  })
  slider(panel.proj, v => setB(state, v))
  slider(panel.grav, v => {
    // A drag that lands within a sliver of the mark snaps to exactly 1 g.
    state.g = on.dragging() && Math.abs(v - ONE_G) < 0.014 ? 1 : v <= 0 ? 0 : gravityAt(v)
  })
  slider(panel.air, v => {
    state.air = v
  })
  panel.oneG.addEventListener('click', () => {
    state.g = 1
    on.dirty()
  })
  // A mark sets the slider to the value it stands at, so that reaching a
  // reading a reader wants is a press rather than a drag to the right pixel.
  for (const [mark, set] of [
    [panel.horizonMark, (): void => void (state.g = HORIZON_GRAVITY)],
    [panel.gridPlain, (): void => void (state.gridInk = 1)],
    [panel.breezeMark, (): void => void (state.wind = GENTLE_BREEZE)],
    [panel.freshMark, (): void => void (state.wind = FRESH_BREEZE)],
    [panel.galeMark, (): void => void (state.wind = STRONG_GALE)],
    [panel.stormMark, (): void => void (state.wind = STORM)],
    [panel.groundMark, (): void => void (state.h = 0)],
    [panel.standingMark, (): void => void (state.h = STANDING_HEIGHT)],
    [panel.naturalMark, (): void => void (state.fov = naturalFov(frameAspect(panel)))],
    [panel.clearMark, (): void => void (state.air = CLEAR)],
    [panel.lightMistMark, (): void => void (state.air = LIGHT_MIST)],
    [panel.mistMark, (): void => void (state.air = MIST)],
    [panel.heavyMistMark, (): void => void (state.air = HEAVY_MIST)],
  ] as const) {
    mark.addEventListener('click', () => {
      set()
      on.dirty()
    })
  }

  for (const [mark, at] of [
    [panel.oneG, ONE_G],
    [panel.horizonMark, HORIZON],
    [panel.gridPlain, GRID_PLAIN],
    [panel.breezeMark, GENTLE_BREEZE / WIND_TOP],
    [panel.freshMark, FRESH_BREEZE / WIND_TOP],
    [panel.galeMark, STRONG_GALE / WIND_TOP],
    [panel.stormMark, STORM / WIND_TOP],
    [panel.groundMark, ON_GROUND],
    [panel.standingMark, STANDING],
    [panel.clearMark, CLEAR],
    [panel.lightMistMark, LIGHT_MIST],
    [panel.mistMark, MIST],
    [panel.heavyMistMark, HEAVY_MIST],
  ] as const) {
    mark.style.left = markAt(at)
  }

  panel.langs.addEventListener('click', e => {
    const lang = buttonOf(e)?.dataset.l
    if (isLang(lang)) {
      on.speak(lang)
      panel.pick.open = false
    }
  })

  // A menu that stays open once the pointer has left it reads as stuck.
  panel.pick.ownerDocument.addEventListener('pointerdown', (e: PointerEvent) => {
    if (panel.pick.open && e.target instanceof Node && !panel.pick.contains(e.target)) {
      panel.pick.open = false
    }
  })

  slider(panel.wind, v => {
    state.wind = v * WIND_TOP
  })
  slider(panel.windCompass.range, v => {
    state.windFrom = asDegrees(v)
  })
  bindWindCompass(panel.windCompass, state, on)
  panel.grid.addEventListener('click', e => {
    const grid = Number(buttonOf(e)?.dataset.v)
    if (isGrid(grid)) {
      state.grid = grid
      on.refresh()
      on.dirty()
    }
  })
  slider(panel.gridInk, v => {
    state.gridInk = gridInkAt(v)
  })
  panel.world.addEventListener('click', e => {
    const world = Number(buttonOf(e)?.dataset.v)
    if (isWorld(world)) {
      state.world = world
      on.dirty()
    }
  })
  panel.views.addEventListener('click', e => {
    const name = buttonOf(e)?.dataset.v
    if (!isViewName(name)) {
      return
    }
    on.halt()
    toView(state, name)
    on.dirty()
  })
  for (const [key, input] of panel.checks) {
    input.addEventListener('change', () => {
      state[key] = flag(input.checked)
      on.dirty()
    })
  }
  panel.next.addEventListener('click', () => on.go(state.stop + 1))
  panel.prev.addEventListener('click', () => on.go(state.stop - 1))
  panel.minimise.addEventListener('click', () => {
    state.min = state.min ? 0 : 1
    on.refresh()
    on.dirty()
  })

  panel.mapFold.addEventListener('click', () => {
    state.mapMin = state.mapMin ? 0 : 1
    on.refresh()
    on.dirty()
  })

  panel.sphereFold.addEventListener('click', () => {
    state.ball = state.ball ? 0 : 1
    on.refresh()
    on.dirty()
  })

  const zoomMap = (by: number): void => {
    const was = state.mapZoom
    state.mapZoom = clampZoom(state.mapZoom + by)
    if (state.mapZoom !== was) {
      on.dirty()
    }
  }
  panel.mapIn.addEventListener('click', () => zoomMap(1))
  panel.mapOut.addEventListener('click', () => zoomMap(-1))
  // The frame's own wheel listener sits on the frame, so a wheel over the map
  // reaches only this one.
  panel.map.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      e.preventDefault()
      zoomMap(e.deltaY < 0 ? 1 : -1)
    },
    { passive: false },
  )
  for (const [name, section] of panel.sections) {
    section.addEventListener('toggle', () => {
      const folded = readFolded(state.folded) ?? new Set<Fold>()
      if (section.open) {
        folded.delete(name)
      } else {
        folded.add(name)
      }
      state.folded = writeFolded(folded)
      on.dirty()
    })
  }
  const shut = (v: Flag): void => {
    state.shut = v
    on.refresh()
    on.dirty()
  }
  panel.close.addEventListener('click', () => shut(1))
  panel.open.addEventListener('click', () => shut(state.shut ? 0 : 1))
}
