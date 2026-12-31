/**
 * Starting the page.
 *
 * The sandbox opens at the tour's first stop, with the panel hidden on a
 * narrow screen and the life stopped where the viewer has asked for less
 * movement.
 */

import { App } from './app.ts'
import { findPanel, refresh } from './panel.ts'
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

const boot = (doc: Document): void => {
  if (window.innerWidth <= NARROW) {
    doc.body.classList.add('shut')
  }
  const state = initial()
  Object.assign(state, STOPS[0].s)
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
    state.move = 0
  }
  const panel = findPanel(doc)
  const canvas = canvasById(doc, 'gl')
  const overlay = canvasById(doc, 'ov')
  const made = Renderer.create({ canvas, ballBox: need(doc, 'ball') })
  if ('why' in made) {
    need(doc, 'failt').textContent = made.why
    need(doc, 'fail').hidden = false
    refresh(panel, state, { skyFailed: false, skyLoading: false, dragging: false })
    return
  }
  new App(state, 0, {
    canvas,
    overlay,
    stick: need(doc, 'stick'),
    panel,
    renderer: made,
  }).start()
}

boot(document)
