/**
 * The picture dialog: what becomes of a picture once it has been taken.
 *
 * The page cannot read its own pixels whenever it likes, which is why
 * `src/picture.ts` takes the picture on the frame the button asked for. The
 * picture is held here from then on, shown to the reader, and handed to
 * whatever the reader asks for: the clipboard, a file, or a tab of its own.
 *
 * One picture is held at a time. The address it is shown and opened at holds
 * it in memory until that address is let go of, so taking another lets go of
 * the one before it, and shutting the dialog lets go of the last. A tab
 * already opened on the address keeps what it has loaded; opening that tab
 * again after the dialog has shut finds nothing, which is the cost of not
 * holding every picture a visit ever took.
 */

import { bindModal, type ModalPieces } from './modal.ts'
import type { Say } from './i18n/say.ts'

/** The picture dialog's own elements. */
export interface PicturePieces extends ModalPieces {
  /** Where the picture is shown, at whatever size the dialog leaves it. */
  readonly shown: HTMLImageElement
  readonly copy: HTMLButtonElement
  readonly save: HTMLButtonElement
  /** The link that opens the picture in a tab of its own. */
  readonly tab: HTMLAnchorElement
  readonly note: HTMLElement
}

/** What the picture dialog asks the rest of the page for. */
export interface PictureAsk {
  /** The words the page is speaking. */
  readonly say: () => Say
  /** An address the picture can be shown, saved and opened at. */
  readonly address: (picture: Blob) => string
  /** Let go of an address, and of the picture it was holding. */
  readonly release: (href: string) => void
  /** Put the picture on the clipboard, which the browser may refuse. */
  readonly copy: (picture: Blob) => Promise<void>
  /** Save what is at that address as a file. */
  readonly save: (href: string) => void
}

/** A picture the dialog is holding, and the address it is held at. */
interface Held {
  readonly picture: Blob
  readonly href: string
}

/**
 * Wire the picture dialog, and hand back the way to show a picture in it.
 *
 * Showing one is what the frame loop does once it has taken it, which is why
 * it is handed back rather than wired to anything here.
 */
export const bindPictures = (pieces: PicturePieces, ask: PictureAsk): ((picture: Blob) => void) => {
  let held: Held | null = null
  const say = (note: string): void => {
    pieces.note.textContent = note
    pieces.note.hidden = note === ''
  }
  const letGo = (): void => {
    if (held) {
      ask.release(held.href)
      held = null
    }
    pieces.shown.removeAttribute('src')
    pieces.tab.removeAttribute('href')
  }
  const modal = bindModal(pieces, letGo)
  pieces.copy.addEventListener('click', () => {
    if (!held) {
      return
    }
    ask.copy(held.picture).then(
      () => {
        say(ask.say().ui.pictureCopied)
      },
      () => {
        // The browser would not take it, so the reader is left with the
        // picture itself, which their own browser can copy and save.
        say(ask.say().ui.pictureManual)
      },
    )
  })
  pieces.save.addEventListener('click', () => {
    if (held) {
      ask.save(held.href)
    }
  })
  return picture => {
    letGo()
    const href = ask.address(picture)
    held = { picture, href }
    pieces.shown.setAttribute('src', href)
    pieces.tab.setAttribute('href', href)
    say('')
    modal.open()
  }
}
