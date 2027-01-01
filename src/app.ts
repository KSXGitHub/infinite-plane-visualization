/**
 * The page: one sandbox state, and the loop that draws it.
 *
 * The loop draws only when something has changed, and then draws one last
 * frame at four samples a pixel once everything has settled, so a still scene
 * costs nothing. While anything is moving it measures how long each frame
 * takes and draws fewer pixels until the frames arrive in time, then works
 * back up once they do.
 */

import { Pace, startingQuality } from './pace.ts'
import { pixelRatio } from './pixels.ts'
import { walk, zoomBy } from './walk.ts'
import { type Lang, resolve } from './i18n/index.ts'
import type { Say } from './i18n/say.ts'
import { Input } from './input.ts'
import { drawMinimap } from './minimap.ts'
import { drawNames, drawOverlay } from './overlay.ts'
import { bindPanel, type Panel, refresh, speak } from './panel.ts'
import { putPictureOnClipboard, putTextOnClipboard } from './clipboard.ts'
import { underModal } from './modal.ts'
import { bindPicture, boxOn, pictureBlob, pictureOf, savePicture } from './picture.ts'
import { bindPictures } from './picturing.ts'
import { bindPausing } from './pausing.ts'
import { bindShare, openShare } from './sharing.ts'
import { SHARED_BY_DEFAULT, type ShareGroup } from './share.ts'
import { askedFor, bindViewing, browserViewing, forThePage, showViewing } from './viewing.ts'
import { describe, type Item } from './readout.ts'
import { Renderer } from './renderer.ts'
import type { Sandbox } from './state.ts'
import { type Saved, save, type Shelf, shelf, written } from './store.ts'
import { thingName } from './thing.ts'
import { go, type Travel } from './tour.ts'
import { count } from './words.ts'
import { FIXTURES } from './world.ts'

/** How many frames of rest it takes before the fine frame is drawn. */
const REST = 8

/** How often the readout is worked out again while only the life moves. */
const READOUT_EVERY = 10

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
  private readonly pace = new Pace(
    startingQuality(pixelRatio(devicePixelRatio), matchMedia('(pointer: coarse)').matches),
  )
  private frameNo = 0
  /** Where the sandbox is kept between visits. */
  private readonly shelf: Shelf
  /**
   * What to do with the sandbox besides storing it, which is how a visit
   * opened from a share link keeps the link in the address bar current.
   */
  private readonly alsoKeep: ((saved: Saved) => void) | null
  /** Put both viewing modes back into their buttons, once they are wired. */
  private showViewing: (() => void) | null = null
  /** Whether the reader has asked for a picture and has yet to be given one. */
  private picture = false
  /** Show a picture once one has been taken, which is wired at the start. */
  private showPicture: ((picture: Blob) => void) | null = null
  /**
   * Which groups the share panel's boxes have checked.
   *
   * It is stored with the sandbox for convenience, and it never travels: a
   * link is made from the sandbox and the language alone.
   */
  private share: readonly ShareGroup[]
  /** When the sandbox was last stored, by the frame clock. */
  private keptAt = 0
  /** The sandbox as it was last stored, so one that has not changed is not written again. */
  private keptText = ''

  constructor(
    state: Sandbox,
    clock: number,
    pieces: Pieces,
    lang: Lang = 'auto',
    keeping: Shelf = shelf(),
    alsoKeep: ((saved: Saved) => void) | null = null,
    share: readonly ShareGroup[] | null = null,
  ) {
    this.shelf = keeping
    this.alsoKeep = alsoKeep
    this.state = state
    this.clock = clock
    this.pieces = pieces
    this.lang = lang
    this.share = share ?? [...SHARED_BY_DEFAULT]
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

  /**
   * Answer the frame coming out a different size, which a page turned on its
   * side and a page whose font has just arrived both do.
   *
   * The readings wrap differently at another width, so the band they sit in
   * is another height, and every control held by the top of that band has
   * moved. The panel is what measures the band, so it is written again
   * before the frame is drawn.
   */
  private relaid = (): void => {
    this.refresh()
    this.dirty()
  }

  private zoom = (factor: number): void => {
    this.travel = null
    zoomBy(this.state, factor)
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
    // The two viewing buttons say what pressing them would do rather than
    // carrying a key of their own, so the catalogue reaches them from here.
    this.showViewing?.()
    this.frameNo = 0
    this.dirty()
  }

  /**
   * Ask for a picture of the frame.
   *
   * Nothing is read here: the pixels a picture is made of last only as long
   * as the frame that drew them, so the loop is asked for a frame and the
   * picture is taken at the end of it.
   */
  private askPicture = (): void => {
    this.picture = true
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
    this.bindViewing(panel, canvas)
    bindPicture(panel.picture, this.askPicture)
    this.showPicture = bindPictures(panel.pictures, {
      say: () => this.say,
      address: picture => URL.createObjectURL(picture),
      release: href => {
        URL.revokeObjectURL(href)
      },
      copy: picture => putPictureOnClipboard(navigator.clipboard, picture),
      save: href => {
        savePicture(canvas.ownerDocument, href)
      },
    })
    const moves = panel.checks.get('move')
    if (moves === undefined) {
      throw new Error('the panel has no box for whether everything moves')
    }
    bindPausing(moves, window, () => underModal(canvas.ownerDocument))
    openShare(panel.share, this.share)
    bindShare(panel.share, {
      saved: () => ({ state: this.state, lang: this.lang }),
      say: () => this.say,
      here: () => window.location.href,
      copy: text => putTextOnClipboard(navigator.clipboard, text),
      chose: groups => {
        this.share = groups
        this.dirty()
      },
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
    new ResizeObserver(this.relaid).observe(canvas)
    void canvas.ownerDocument.fonts?.ready.then(this.relaid)
    this.dirty()
    this.refresh()
  }

  private tick = (t: number): void => {
    const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 1 / 60
    const shown = this.pace.shows(!this.pieces.canvas.ownerDocument.hidden)
    if (this.last && this.idle === 0 && shown) {
      this.pace.measure(t - this.last)
    } else {
      this.pace.skipped()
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
    // The picture is taken from a frame drawn as a frame of rest is drawn, and
    // the loop draws one as soon as a picture is asked for rather than waiting
    // for the rest, since a plane with life moving on it never comes to rest.
    if (this.need || on) {
      const same = !this.need && !this.picture
      this.need = false
      this.idle = 0
      this.draw(this.picture, same)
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
    const saved: Saved = { state: this.state, lang: this.lang, share: this.share }
    const text = written(saved)
    if (text !== this.keptText) {
      this.keptText = text
      save(this.shelf, text)
      this.alsoKeep?.(saved)
    }
  }

  /**
   * Wire the two buttons that take more of the screen, and the key that works
   * each of them.
   *
   * Neither mode is the page's to set, so what the buttons show is written
   * from what the browser reports, whenever it reports a change and whenever
   * the language changes.
   */
  private bindViewing(panel: Panel, canvas: HTMLCanvasElement): void {
    const viewing = browserViewing(canvas)
    const show = (): void => {
      showViewing(panel.viewing, this.say.ui.viewing, viewing)
    }
    const toggles = bindViewing(panel.viewing, viewing, show)
    for (const event of ['fullscreenchange', 'pointerlockchange'] as const) {
      canvas.ownerDocument.addEventListener(event, show)
    }
    this.showViewing = show
    window.addEventListener('keydown', event => {
      const asked = askedFor(event.key, event)
      if (asked === null || !forThePage(event.target) || underModal(canvas.ownerDocument)) {
        return
      }
      event.preventDefault()
      toggles[asked]()
    })
    show()
  }

  /** Follow how long the frames are taking, and resize the drawing to suit. */
  /** Walk, climb or push the frame, by however long the last frame took. */
  private move(dt: number): void {
    if (walk(this.state, this.input.keys, this.input.joy, dt)) {
      this.need = true
    }
  }

  /** Draw one frame, and after it the overlay and the words. */
  private draw(fine: boolean, same: boolean): void {
    const { renderer, panel, canvas, overlay } = this.pieces
    const state = this.state
    const W = canvas.clientWidth
    const H2 = canvas.clientHeight
    const dpr = pixelRatio(devicePixelRatio)
    const ow = Math.round(W * dpr)
    const oh = Math.round(H2 * dpr)
    if (overlay.width !== ow || overlay.height !== oh) {
      overlay.width = ow
      overlay.height = oh
    }
    // Where every pixel is asked for, the pacer still measures, so that
    // turning it off again starts from what the frames have been costing.
    const quality = state.full === 1 ? 1 : this.pace.quality
    const drawn = renderer.draw(this.say, state, this.clock, fine, same, quality, this.dirty)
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
    // Every canvas holds this frame now, and the browser has yet to show it,
    // so this is the one point where its pixels can be read back. The map is
    // drawn in a corner of the frame rather than over the whole of it, so it
    // is placed by where the page is showing it.
    if (fine && this.picture) {
      this.picture = false
      const taken = pictureOf(canvas.ownerDocument, { width: W, height: H2 }, [
        { of: canvas, at: null },
        { of: overlay, at: null },
        { of: panel.map, at: boxOn(canvas, panel.map) },
      ])
      if (taken) {
        // Writing the PNG is the browser's to finish in its own time, and
        // nothing of the frame is needed once the pixels are on this canvas.
        void pictureBlob(taken).then(written => {
          if (written) {
            this.showPicture?.(written)
          }
        })
      }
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
      this.pace.fps || null,
      drawn.near ? count(this.say, drawn.parts) : null,
    )
  }
}
