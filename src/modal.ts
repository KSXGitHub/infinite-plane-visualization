/**
 * A dialog the page opens over everything else.
 *
 * The share dialog and the picture dialog are the same machinery holding
 * different things: a `<dialog>` shown with `showModal`, which the browser
 * draws over the page, makes the rest of it inert, shuts on Escape, and gives
 * the focus back to whatever had it. What each dialog holds stays in the
 * module whose feature it is.
 *
 * The `closedby` attribute and `requestClose` would say some of this in the
 * markup, but both arrived in Firefox 139 and later and the page is built for
 * 136, so the button that shuts a dialog is wired here instead.
 */

/** A dialog and the button that shuts it. */
export interface ModalPieces {
  readonly dialog: HTMLDialogElement
  readonly close: HTMLButtonElement
}

/** A dialog the page can open and shut. */
export interface Modal {
  /** Open it over the page, which leaves the rest of the page inert. */
  readonly open: () => void
  /** Shut it, which the button and the Escape key also do. */
  readonly shut: () => void
}

/**
 * Wire a dialog, and say what to do each time it shuts.
 *
 * Escape shuts a modal dialog without asking the page, and a dialog shut that
 * way sends the same event as one shut from its button, so a dialog holding
 * something to let go of lets go of it either way.
 */
export const bindModal = (pieces: ModalPieces, shut: () => void = () => {}): Modal => {
  pieces.close.addEventListener('click', () => {
    pieces.dialog.close()
  })
  pieces.dialog.addEventListener('close', shut)
  return {
    open: () => {
      pieces.dialog.showModal()
    },
    shut: () => {
      pieces.dialog.close()
    },
  }
}

/**
 * Whether a dialog is open over the page.
 *
 * A modal dialog takes the whole page, so a key press the page would
 * otherwise act on belongs to the dialog while one is open. The page is asked
 * rather than each dialog, since what matters is that one of them is open.
 */
export const underModal = (doc: Document): boolean => doc.querySelector('dialog[open]') !== null
