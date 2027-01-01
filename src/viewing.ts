/**
 * The two ways the page can take more of the screen than a page usually has:
 * filling it, and taking the pointer.
 *
 * Neither belongs to the sandbox. Filling the screen is something the browser
 * grants to a window, and taking the pointer is something it grants to an
 * element, so neither is written to the store, carried by a share link or read
 * from the address. A visitor arriving on a link gets the plane the link
 * carries, in whatever window they opened it in.
 *
 * Both are asked for rather than set: a browser can refuse either, and does
 * where the ask did not come from a gesture the viewer made. So nothing here
 * records what it asked for. What the button shows comes from what the browser
 * reports, which it reports again whenever it changes.
 */

import { asDegrees, type Degrees } from './angle.ts'

/**
 * What the page asks the browser for, and what it reports back.
 *
 * A test hands in its own, because neither filling the screen nor taking the
 * pointer happens without a browser.
 */
export interface Viewing {
  /** Whether the browser would give a page the screen at all. */
  readonly fills: boolean
  /** Whether the browser would give an element the pointer at all. */
  readonly takes: boolean
  /** Whether the page fills the screen now. */
  readonly filling: () => boolean
  /** Ask to fill the screen, or to stop filling it. */
  readonly fill: (want: boolean) => Promise<void>
  /** Whether the pointer is the page's now. */
  readonly taking: () => boolean
  /** Ask for the pointer, or give it back. */
  readonly take: (want: boolean) => Promise<void>
}

/** The buttons the two modes are worked by, and the canvas the pointer is taken on. */
export interface ViewingPieces {
  readonly fill: HTMLButtonElement
  readonly immerse: HTMLButtonElement
}

/** Which mode a key press asks for, or nothing where it asks for neither. */
export type Asked = 'fill' | 'immerse'

/**
 * What a key press asks for.
 *
 * Enter takes the pointer and Alt with Enter fills the screen, so the two are
 * told apart by Alt alone. A press carrying Ctrl or the platform's own
 * modifier is the browser's or the window manager's to read, and a press on a
 * control is that control's, which is why a press is only read where the
 * canvas or the page itself has the focus.
 */
export const askedFor = (
  key: string,
  held: { readonly altKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly shiftKey: boolean },
): Asked | null => {
  if (key !== 'Enter' || held.ctrlKey || held.metaKey || held.shiftKey) {
    return null
  }
  return held.altKey ? 'fill' : 'immerse'
}

/**
 * Whether a key press on this element is the page's to read.
 *
 * Enter on a button presses it and Enter in a field submits it, so a press is
 * the page's only where nothing that reads Enter itself has the focus.
 */
export const forThePage = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) {
    return true
  }
  return target.closest('button, a, input, select, textarea, summary, [contenteditable]') === null
}

/** The word a button shows, which says what pressing it would do. */
export interface ViewingWords {
  readonly fill: string
  readonly unfill: string
  readonly immerse: string
  readonly emerge: string
}

/**
 * Put one mode into its button: which symbol it shows, and what it says.
 *
 * The two symbols both sit in the markup, and the one shown is the one for
 * what pressing the button would do.
 */
const mark = (button: HTMLButtonElement, on: boolean, word: string): void => {
  button.setAttribute('aria-pressed', String(on))
  button.setAttribute('aria-label', word)
  button.setAttribute('title', word)
  for (const shape of button.querySelectorAll('svg')) {
    shape.toggleAttribute('hidden', shape.dataset.when !== (on ? 'on' : 'off'))
  }
}

/**
 * Put the state of both modes into their buttons.
 *
 * Each button says what pressing it would do rather than which mode the page
 * is in, because that is what somebody reaching for it wants to know. The
 * symbol follows the same rule: the arrows point outwards where pressing would
 * fill the screen and inwards where it would leave.
 *
 * A button for a mode the browser does not have is taken off the page. Safari
 * on iOS gives a page neither mode, and a device with no mouse or trackpad has
 * no pointer to take, so leaving the button there offers a press that moves
 * nothing and says nothing about why.
 */
export const showViewing = (pieces: ViewingPieces, words: ViewingWords, viewing: Viewing): void => {
  const filling = viewing.filling()
  const taking = viewing.taking()
  mark(pieces.fill, filling, filling ? words.unfill : words.fill)
  mark(pieces.immerse, taking, taking ? words.emerge : words.immerse)
  pieces.fill.hidden = !viewing.fills
  pieces.immerse.hidden = !viewing.takes
}

/**
 * Wire both buttons and hand back the toggles the keys use.
 *
 * A browser that refuses either ask leaves the page as it was, and since what
 * the buttons show comes from what the browser reports, they go on saying what
 * is true rather than what was asked for.
 */
export const bindViewing = (
  pieces: ViewingPieces,
  viewing: Viewing,
  show: () => void,
): { readonly fill: () => void; readonly immerse: () => void } => {
  const ask = (want: Promise<void>): void => {
    want.then(show, show)
  }
  const toggles = {
    fill: (): void => {
      ask(viewing.fill(!viewing.filling()))
    },
    immerse: (): void => {
      ask(viewing.take(!viewing.taking()))
    },
  }
  pieces.fill.addEventListener('click', toggles.fill)
  pieces.immerse.addEventListener('click', toggles.immerse)
  return toggles
}

/**
 * How far the view turns for a mouse that moved while the pointer was taken.
 *
 * The movement is in pixels and the turn is in degrees, measured so that the
 * mouse and the view go the same way: moving right looks right, and moving
 * forwards looks up. That is the opposite of a drag, where the viewer has hold
 * of the scene rather than of their own head.
 *
 * What one pixel is worth is the field of view over the height of the frame,
 * so that the part of the scene under the pointer stays under it however far
 * the view is zoomed in.
 */
export const turnedBy = (moved: number, fov: Degrees, height: number): Degrees =>
  asDegrees((moved * fov) / Math.max(height, 1))

/**
 * The browser's own answer to both asks, for the page a canvas sits in.
 *
 * Every call is wrapped, because a browser refuses an ask it did not get from
 * a gesture and one made while it is already leaving the other mode, and a
 * refusal here is not worth stopping the page for: the buttons go on showing
 * what is true.
 */
export const browserViewing = (canvas: HTMLCanvasElement): Viewing => {
  const doc = canvas.ownerDocument
  const page = doc.defaultView
  return {
    // What a browser will not do is asked of the browser rather than read off
    // the user agent. `fullscreenEnabled` is false where the document may not
    // have the screen, which is every document on an iPhone and one in a frame
    // that was not allowed it. There is no such answer for the pointer, so the
    // question is whether the browser has the call and whether the device has
    // a pointer to take: a finger is not one, and no press of it could be the
    // movement the mode reads.
    fills: typeof doc.documentElement.requestFullscreen === 'function' && doc.fullscreenEnabled,
    takes: typeof canvas.requestPointerLock === 'function' && Boolean(page?.matchMedia('(any-pointer: fine)').matches),
    // An element is always truthy, so this reports the screen filled only where
    // the browser named the element filling it. Asking whether it is not null
    // would report a browser that has no such property as filled for good.
    filling: () => Boolean(doc.fullscreenElement),
    fill: async want => {
      try {
        await (want ? doc.documentElement.requestFullscreen() : doc.exitFullscreen())
      } catch {
        // The browser refused, so the page stays as it is.
      }
    },
    taking: () => doc.pointerLockElement === canvas,
    take: async want => {
      try {
        await (want ? canvas.requestPointerLock() : doc.exitPointerLock())
      } catch {
        // The browser refused, so the page stays as it is.
      }
    },
  }
}
