/**
 * The page: one sandbox state, and the loop that draws it.
 *
 * The loop draws only when something has changed, and then draws one last
 * frame at four samples a pixel once everything has settled, so a still scene
 * costs nothing. While anything is moving it measures how long each frame
 * takes and draws fewer pixels until the frames arrive in time, then works
 * back up once they do.
 */

import { frame, setFrame } from './scales.ts'
import { H } from './camera.ts'
import { type Lang, resolve } from './i18n/index.ts'
import type { Say } from './i18n/say.ts'
import { Input } from './input.ts'
import { drawMinimap } from './minimap.ts'
import { drawNames, drawOverlay } from './overlay.ts'
import { bindPanel, type Panel, refresh, speak } from './panel.ts'
import { describe, type Item } from './readout.ts'
import { Renderer } from './renderer.ts'
import type { Sandbox } from './state.ts'
import { type Saved, save, type Shelf, shelf, written } from './store.ts'
import { thingName } from './thing.ts'
import { go, type Travel } from './tour.ts'
import { count } from './words.ts'
import { FIXTURES } from './world.ts'

/** How long a frame may take before the drawing is made smaller, in ms. */
const SLOW = 26

/** How short a frame has to be before the drawing grows again, in ms. */
const FAST = 19

/** How many slow frames in a row it takes to make the drawing smaller. */
const SLOW_RUN = 8

/** How many fast frames in a row it takes to make the drawing larger. */
const FAST_RUN = 240

/** The smallest fraction of the display's pixels the frame is drawn at. */
const COARSEST = 0.4

/** How many frames of rest it takes before the fine frame is drawn. */
const REST = 8

/** How often the readout is worked out again while only the life moves. */
const READOUT_EVERY = 10

/** How fast walking is, as a fraction of the height above the ground. */
const WALK = 0.9

/** The slowest walking speed, in metres a second. */
const WALK_FLOOR = 4

/** How much faster walking is with shift held. */
const SPRINT = 6

/** How fast Q and E climb, as a rate. */
const CLIMB = 1.6

/** How often at most the sandbox is stored while it is changing, in ms. */
const KEEP_EVERY = 1000

export interface Pieces {
  readonly canvas: HTMLCanvasElement
  readonly overlay: HTMLCanvasElement
  readonly stick: HTMLElement
  readonly panel: Panel
  readonly renderer: Renderer
}

const box = (e: HTMLElement): readonly [number, number, number, number] => [
  e.offsetLeft,
  e.offsetTop,
  e.offsetWidth,
  e.offsetHeight,
]

export class App {
  private readonly state: Sandbox
  /** Which language the viewer asked for, `auto` being the browser's own. */
  private lang: Lang = 'auto'
  /** The catalogue that choice resolves to, which every word comes from. */
  private say: Say = resolve('auto')
  private readonly pieces: Pieces
  private readonly input = new Input()
  private readonly cx: CanvasRenderingContext2D
  /** The map in the corner, or nothing where the browser would not give one. */
  private readonly mapCx: CanvasRenderingContext2D | null
  /** Seconds of life on the plane, which runs only while something moves. */
  private clock: number
  private travel: Travel | null = null
  private need = true
  private running = false
  private last = 0
  private idle = 0
  private slow = 0
  private fast = 0
  private fps = 0
  private quality = 1
  private frameNo = 0
  /** Where the sandbox is kept between visits. */
  private readonly shelf: Shelf = shelf()
  /** When the sandbox was last stored, by the frame clock. */
  private keptAt = 0
  /** The sandbox as it was last stored, so one that has not changed is not written again. */
  private keptText = ''

  constructor(state: Sandbox, clock: number, pieces: Pieces, lang: Lang = 'auto') {
    this.state = state
    this.clock = clock
    this.pieces = pieces
    this.lang = lang
    this.say = resolve(lang, navigator.languages)
    const cx = pieces.overlay.getContext('2d')
    if (!cx) {
      throw new Error('the browser would not give a 2D context for the overlay')
    }
    this.cx = cx
    this.mapCx = pieces.panel.map.getContext('2d')
  }

  /**
   * Draw the map in the corner, which follows the viewer rather than the
   * clock, so it is redrawn only on a frame where the camera has moved.
   */
  private mapFrame(dpr: number): void {
    const { map } = this.pieces.panel
    if (!this.mapCx || this.state.mapMin) {
      return
    }
    const size = map.clientWidth
    if (!size) {
      return
    }
    const pixels = Math.round(size * dpr)
    if (map.width !== pixels) {
      map.width = pixels
      map.height = pixels
    }
    drawMinimap(this.mapCx, this.say, this.state, {
      size,
      aspect: this.pieces.canvas.clientWidth / Math.max(1, this.pieces.canvas.clientHeight),
      dpr,
    })
  }

  /** Ask for a frame, starting the loop if it has stopped. */
  dirty = (): void => {
    this.need = true
    if (!this.running) {
      this.running = true
      this.last = 0
      requestAnimationFrame(this.tick)
    }
  }

  private halt = (): void => {
    this.travel = null
  }

  private zoom = (factor: number): void => {
    this.travel = null
    const state = this.state
    if (state.b) {
      setFrame(state, frame(state) * factor)
    } else {
      state.fov = Math.min(115, Math.max(0.1, state.fov * factor))
    }
    this.dirty()
  }

  private refresh = (): void => {
    const { renderer, panel } = this.pieces
    refresh(panel, this.say, this.state, {
      skyFailed: renderer.skyFailed,
      skyLoading: renderer.skyLoading(this.state),
      dragging: this.input.dragging,
      lang: this.lang,
    })
  }

  /** Speak another language, which redraws every word on the page. */
  private speak = (lang: Lang): void => {
    this.lang = lang
    this.say = resolve(lang, navigator.languages)
    speak(this.pieces.panel.card.ownerDocument, this.say)
    this.frameNo = 0
    this.dirty()
  }

  private go = (index: number): void => {
    this.travel = go(this.state, index, this.reduced)
    this.dirty()
  }

  /** Whether the viewer asked for less movement, which stops the life. */
  private get reduced(): boolean {
    return matchMedia('(prefers-reduced-motion:reduce)').matches
  }

  /** Wire the controls and draw the first frame. */
  start(): void {
    const { canvas, stick, panel } = this.pieces
    bindPanel(panel, this.state, {
      dirty: this.dirty,
      halt: this.halt,
      go: this.go,
      dragging: () => this.input.dragging,
      refresh: this.refresh,
      speak: this.speak,
    })
    speak(panel.card.ownerDocument, this.say)
    this.input.bind(canvas, stick, this.state, {
      dirty: this.dirty,
      halt: this.halt,
      zoom: this.zoom,
      refresh: this.refresh,
    })
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault()
    })
    new ResizeObserver(this.dirty).observe(canvas)
    void canvas.ownerDocument.fonts?.ready.then(this.dirty)
    this.dirty()
    this.refresh()
  }

  private tick = (t: number): void => {
    const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 1 / 60
    if (this.last && this.idle === 0) {
      this.measure(t - this.last)
    }
    this.last = t
    if (this.travel) {
      this.need = true
      if (!this.travel(t)) {
        this.travel = null
      }
    }
    this.move(dt)
    if (t - this.keptAt >= KEEP_EVERY) {
      this.keptAt = t
      this.keep()
    }
    const on = this.pieces.renderer.alive(this.state)
    if (on) {
      this.clock += dt
    }
    if (this.need || on) {
      const same = !this.need
      this.need = false
      this.idle = 0
      this.draw(false, same)
      requestAnimationFrame(this.tick)
    } else if (++this.idle < REST) {
      requestAnimationFrame(this.tick)
    } else {
      this.idle = 0
      this.running = false
      this.draw(true, false)
      this.keep()
    }
  }

  /**
   * Store the sandbox, where it has changed since it was last stored.
   *
   * Writing is synchronous, so a sandbox that says what the stored one says is
   * not written again. Walking changes it every frame, which is why the frame
   * loop calls this at a rate rather than on every change.
   */
  private keep = (): void => {
    const saved: Saved = { state: this.state, lang: this.lang }
    const text = written(saved)
    if (text !== this.keptText) {
      this.keptText = text
      save(this.shelf, text)
    }
  }

  /** Follow how long the frames are taking, and resize the drawing to suit. */
  private measure(ms: number): void {
    this.fps = Math.round(this.fps ? this.fps * 0.9 + 100 / ms : 1000 / ms)
    if (ms > SLOW) {
      this.fast = 0
      if (++this.slow > SLOW_RUN && this.quality > COARSEST) {
        this.quality *= 0.8
        this.slow = 0
      }
    } else {
      this.slow = 0
      if (ms < FAST && ++this.fast > FAST_RUN && this.quality < 1) {
        this.quality = Math.min(1, this.quality / 0.8)
        this.fast = 0
      }
    }
  }

  /** Walk, climb or push the frame, by however long the last frame took. */
  private move(dt: number): void {
    const state = this.state
    const keys = this.input.keys
    const held = (...codes: readonly string[]): number => (codes.some(c => keys.has(c)) ? 1 : 0)
    const mx = this.input.joy[0] + held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
    const mz = -this.input.joy[1] + held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
    const my = held('KeyE') - held('KeyQ')
    if (!mx && !mz && !my) {
      return
    }
    this.need = true
    const speed =
      (state.b ? frame(state) * 0.45 : Math.max(WALK_FLOOR, Math.abs(state.h) * WALK)) *
      (held('ShiftLeft', 'ShiftRight') ? SPRINT : 1) *
      dt
    const y = (state.yaw * Math.PI) / 180
    state.x += (mx * Math.cos(y) + mz * Math.sin(y)) * speed
    state.z += (mz * Math.cos(y) - mx * Math.sin(y)) * speed
    if (my) {
      if (state.b) {
        setFrame(state, frame(state) * Math.exp(my * dt * CLIMB))
      } else {
        state.h = Math.min(3e7, Math.max(-3e7, 0.5 * Math.sinh(Math.asinh(H(state) / 0.5) + my * dt * CLIMB)))
        // Passing through the ground stops at a hand's breadth either side, so
        // that the eye is never exactly in the surface.
        if (Math.abs(state.h) < 0.05) {
          state.h = my * 0.05
        }
      }
    }
  }

  /** Draw one frame, and after it the overlay and the words. */
  private draw(fine: boolean, same: boolean): void {
    const { renderer, panel, canvas, overlay } = this.pieces
    const state = this.state
    const W = canvas.clientWidth
    const H2 = canvas.clientHeight
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const ow = Math.round(W * dpr)
    const oh = Math.round(H2 * dpr)
    if (overlay.width !== ow || overlay.height !== oh) {
      overlay.width = ow
      overlay.height = oh
    }
    const drawn = renderer.draw(this.say, state, this.clock, fine, same, this.quality, this.dirty)
    // While only the life moves, the words and the panel are worked out every
    // tenth frame: nothing they say changes faster than that.
    if (same && ++this.frameNo % READOUT_EVERY) {
      return
    }
    const card = box(panel.card)
    if (!same) {
      drawOverlay(this.cx, this.say, state, drawn.view, W, H2, dpr, {
        readHeight: panel.read.offsetHeight,
        card,
      })
      if (state.names) {
        for (const p of drawn.panes) {
          drawNames(this.cx, this.say, state, p.labels, p.x, p.w, H2, H2 - panel.read.offsetHeight, card)
        }
      }
      this.mapFrame(dpr)
    }
    const items: Item[] = renderer.items.map(([thing, x, y, z, radius]) => ({
      name: thingName(this.say, thing),
      at: [x, y, z],
      radius,
    }))
    const words = describe({
      say: this.say,
      state,
      view: drawn.view,
      aim: drawn.aim,
      items,
      fixtures: FIXTURES,
      height: H2,
    })
    panel.r1.textContent = words.aimed
    panel.r2.textContent = words.horizon
    this.refresh()
    panel.perf.textContent = this.say.panel.performance(
      `${drawn.width} × ${drawn.height}`,
      this.fps || null,
      drawn.near ? count(this.say, drawn.parts) : null,
    )
  }
}
