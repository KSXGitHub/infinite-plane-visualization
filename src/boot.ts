/**
 * Starting the page.
 *
 * The sandbox opens at the tour's first stop, with the panel hidden on a
 * narrow screen and the life stopped where the viewer has asked for less
 * movement. A visit that left a sandbox behind opens on that instead.
 *
 * `src/main.ts` is the entry the bundle is built from, and does nothing but
 * call this on the page it was loaded into. The two are apart so that a test
 * can boot a document of its own, which an entry that boots on import cannot
 * be asked to do twice.
 */

import { decode, encode, type Read } from './share.ts'
import { linkTo } from './sharing.ts'
import { load, shelf, shelfFor } from './store.ts'
import { type Lang, resolve } from './i18n/index.ts'
import { App } from './app.ts'
import { findPanel, refresh, speak } from './panel.ts'
import { Renderer } from './renderer.ts'
import { initial } from './state.ts'
import { STOPS } from './tour.ts'

/** Below this width in CSS pixels the panel covers the frame. */
const NARROW = 680

/** Below this height in CSS pixels the panel covers the frame. */
const SHORT = 480

/**
 * Whether a visit opens with the panel hidden, which is wherever the panel
 * would cover the screen rather than stand in a column beside the frame.
 *
 * `src/index.html` lays the panel over the screen at these same two sizes, so
 * a window that opens the panel hidden is a window whose panel is a sheet.
 *
 * Where the panel covers the screen it is something a reader opens and leaves
 * rather than a part of the sandbox they set, so a visit opens on the plane
 * whatever the last visit was looking at. Where it stands beside the frame it
 * is a part of the sandbox, and a reader who hid it finds it hidden.
 */
export const startsShut = (width: number, height: number): boolean => width <= NARROW || height <= SHORT

const need = (doc: Document, id: string): HTMLElement => {
  const found = doc.getElementById(id)
  if (!found) {
    throw new Error(`the page has no element with the id ${id}`)
  }
  return found
}

const canvasById = (doc: Document, id: string): HTMLCanvasElement => {
  const found = need(doc, id)
  if (!(found instanceof HTMLCanvasElement)) {
    throw new Error(`the element ${id} is not a canvas`)
  }
  return found
}

export const boot = (doc: Document): void => {
  // What the last visit left, where this browser kept it and the page can
  // still read it back.
  const mine = load(shelf())
  // A share link is read before that, and a visit that arrives on one keeps
  // nothing in the browser's own store: what it is given and whatever the
  // reader does to it go on a shelf that lasts only while the page is open.
  const arrived = readFragment(window.location.hash)
  const shared = arrived !== null && arrived.ok ? arrived : null
  const keeping = shelfFor(shared !== null)
  const kept = shared?.saved ?? mine
  // A link that leaves the language out is opened in the reader's own.
  const lang: Lang = (shared?.groups.has('lang') ? shared.saved.lang : mine?.lang) ?? 'auto'
  const state = kept?.state ?? initial()
  // A screen the panel would cover opens on the plane, whether or not a
  // sandbox was kept, since nothing of the plane shows from behind a panel
  // over the whole screen. The test only ever hides the panel, so a wide
  // screen keeps whatever the kept sandbox says.
  if (startsShut(window.innerWidth, window.innerHeight)) {
    state.shut = 1
  }
  if (!kept) {
    Object.assign(state, STOPS[0].s)
    // A viewer who asked for less movement gets a still plane to open on. A
    // kept sandbox says what they chose after that, so it stands.
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
      state.move = 0
    }
  }
  // A share link pasted into the address bar of a page already open changes
  // the fragment without loading anything, so the page reads it by loading
  // again. The page's own writes go through `replaceState`, which fires no
  // such event, so this only ever follows something the reader did.
  window.addEventListener('hashchange', () => {
    window.location.reload()
  })
  const panel = findPanel(doc)
  const canvas = canvasById(doc, 'gl')
  const overlay = canvasById(doc, 'ov')
  const say = resolve(lang, navigator.languages)
  speak(doc, say)
  // What the fragment was, said at the top of the controls rather than in the
  // share dialog, which a reader who arrived on a link never has to open. It
  // is said whichever screen the visit ends on, and stands for the visit.
  if (arrived !== null) {
    panel.visit.textContent = arrived.ok
      ? say.ui.shareVisit
      : arrived.why === 'newer'
        ? say.ui.shareNewer
        : say.ui.shareUnread
    panel.visit.hidden = false
  }
  const made = Renderer.create({ canvas, ballBox: need(doc, 'ball') })
  if ('why' in made) {
    if (made.why !== null) {
      need(doc, 'failt').textContent = say.ui.shaderRejected(made.why)
    }
    need(doc, 'fail').hidden = false
    refresh(panel, say, state, { skyFailed: false, skyLoading: false, dragging: false, lang })
    return
  }
  new App(
    state,
    0,
    {
      canvas,
      overlay,
      stick: need(doc, 'stick'),
      panel,
      renderer: made,
    },
    lang,
    keeping,
    // A visit opened from a share link keeps the address bar current, so the
    // link can be copied from it at any point rather than only as it arrived.
    // A visit with no fragment leaves the address bar alone.
    shared
      ? saved => {
          const code = encode(saved, shared.groups)
          if (code !== null) {
            window.history.replaceState(null, '', linkTo(window.location.href, code))
          }
        }
      : null,
    // The boxes open on the reader's own remembered choice, whether or not
    // this visit arrived on a link, in the way the language does. A link
    // carries no such choice, and a visit from one writes nothing back.
    mine?.share ?? null,
  ).start()
}

/**
 * What a share link's fragment describes, or nothing where there was no
 * fragment at all.
 *
 * A fragment this page cannot read is cleared from the address bar, since the
 * visit goes on without it and a link that opens on something else is worse
 * than no link. What was wrong with it is said where the reader can see it.
 */
const readFragment = (hash: string): Read | null => {
  const code = hash.replace(/^#/, '')
  if (code === '') {
    return null
  }
  const read = decode(code)
  if (!read.ok) {
    window.history.replaceState(null, '', window.location.href.split('#')[0])
  }
  return read
}
