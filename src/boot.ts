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

import { load, shelf } from './store.ts'
import { type Lang, resolve } from './i18n/index.ts'
import { App } from './app.ts'
import { findPanel, refresh, speak } from './panel.ts'
import { Renderer } from './renderer.ts'
import { initial } from './state.ts'
import { STOPS } from './tour.ts'

/** Below this width in CSS pixels the panel starts hidden. */
const NARROW = 680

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
  const kept = load(shelf())
  const lang: Lang = kept?.lang ?? 'auto'
  const state = kept?.state ?? initial()
  if (!kept) {
    // A narrow screen has no room for the panel beside the frame, so a first
    // visit there opens with it shut. A kept sandbox says what the viewer
    // chose after that, so it stands.
    if (window.innerWidth <= NARROW) {
      state.shut = 1
    }
    Object.assign(state, STOPS[0].s)
    // A viewer who asked for less movement gets a still plane to open on. A
    // kept sandbox says what they chose after that, so it stands.
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
      state.move = 0
    }
  }
  const panel = findPanel(doc)
  const canvas = canvasById(doc, 'gl')
  const overlay = canvasById(doc, 'ov')
  const say = resolve(lang, navigator.languages)
  speak(doc, say)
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
  ).start()
}
