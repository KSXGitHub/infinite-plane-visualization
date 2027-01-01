/**
 * The page, parsed into a document a test can drive.
 *
 * `src/panel.ts` and `src/input.ts` read the markup and wire the controls to
 * the sandbox, so what they do can only be checked against the real
 * `src/index.html` rather than against a fixture written beside them. The
 * document comes from [happy-dom](https://github.com/capricorn86/happy-dom),
 * a dev dependency, and the constructors the modules name are installed as
 * globals because that is where a browser keeps them.
 */

import { readFileSync } from 'node:fs'
import { Window } from 'happy-dom'

/** The names a module under test reads off the global object. */
const GLOBALS = [
  'Element',
  'Event',
  'HTMLButtonElement',
  'HTMLCanvasElement',
  'HTMLDetailsElement',
  'HTMLElement',
  'HTMLInputElement',
  'HTMLOutputElement',
  'KeyboardEvent',
  'MouseEvent',
  'Node',
  'PointerEvent',
  'WheelEvent',
] as const

export interface Page {
  readonly doc: Document
  /** Undo the globals this page installed. */
  readonly close: () => void
}

/**
 * Parse `src/index.html` into a document, with the page's own globals in
 * place for as long as it is open.
 */
export const openPage = (): Page => {
  const win = new Window({ url: 'https://example.com/' })
  win.document.write(readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'))
  const had = new Map<string, unknown>()
  for (const name of GLOBALS) {
    had.set(name, Reflect.get(globalThis, name))
    Reflect.set(globalThis, name, Reflect.get(win, name))
  }
  // happy-dom's document implements the page's interface without declaring
  // it, so the two types have to be bridged here rather than at each use.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const doc = win.document as unknown as Document
  return {
    doc,
    close: () => {
      for (const [name, was] of had) {
        if (was === undefined) {
          Reflect.deleteProperty(globalThis, name)
        } else {
          Reflect.set(globalThis, name, was)
        }
      }
    },
  }
}

/** The element of that id, as the kind the caller needs it to be. */
export const elementIn = <T>(page: Page, id: string, kind: abstract new (...args: never) => T): T => {
  const found = page.doc.getElementById(id)
  if (!(found instanceof kind)) {
    throw new Error(`the page has no ${kind.name} with the id ${id}`)
  }
  return found
}

/**
 * A box of that position and size, which stands in for what a laid-out
 * element would report.
 */
export const boxOf = (left: number, top: number, width: number, height: number): DOMRect => ({
  x: left,
  y: top,
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
  toJSON: () => ({}),
})
