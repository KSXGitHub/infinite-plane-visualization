/**
 * The share panel: which parts of the setup a link carries, and the link.
 *
 * What the checkboxes hold is about sharing rather than about the plane, so it
 * is kept here rather than in the sandbox, and a visit opens with every part
 * checked but the language. A reader who opens a share link sees the plane as
 * the sharer left it whatever their own language is, which is why that one
 * part is left out by default.
 *
 * The link is built from the address the page is open at, with whatever
 * followed the `#` replaced, so a link made from a share link carries the
 * setup as it stands now rather than the one it arrived with.
 */

import type { Say } from './i18n/say.ts'
import { encode, SHARE_GROUPS, SHARED_BY_DEFAULT, type ShareGroup } from './share.ts'
import type { Shareable } from './store.ts'

/** The share panel's own elements. */
export interface SharePieces {
  /** One checkbox per group of fields, by the group it leaves in or out. */
  readonly boxes: ReadonlyMap<ShareGroup, HTMLInputElement>
  readonly copy: HTMLButtonElement
  readonly note: HTMLElement
  readonly link: HTMLInputElement
}

/** What the share panel asks the rest of the page for. */
export interface ShareAsk {
  /** The setup as it stands, which is what a link is made of. */
  readonly saved: () => Shareable
  /** The words the page is speaking. */
  readonly say: () => Say
  /** The address the page is open at, whose fragment a link replaces. */
  readonly here: () => string
  /** Put text on the clipboard, which the browser may refuse. */
  readonly copy: (text: string) => Promise<void>
  /**
   * A box was moved, so this is the choice to remember.
   *
   * The choice is kept between visits but never travels: a link carries the
   * sandbox and the language, which is all the encoder is offered.
   */
  readonly chose: (groups: readonly ShareGroup[]) => void
}

/** The groups the boxes have checked. */
const checked = (pieces: SharePieces): Set<ShareGroup> =>
  new Set(SHARE_GROUPS.filter(group => pieces.boxes.get(group)?.checked))

/** The address a code makes a link of, which is this page's with a new fragment. */
export const linkTo = (here: string, code: string): string => `${here.split('#')[0]}#${code}`

/**
 * What the share panel shows, given the setup and what is checked.
 *
 * The link is shown whether or not the clipboard took it, so that a browser
 * which refuses the clipboard still leaves something to copy by hand.
 */
export const shareState = (
  pieces: SharePieces,
  ask: ShareAsk,
): { readonly note: string; readonly link: string | null } => {
  const say = ask.say()
  const groups = checked(pieces)
  if (groups.size === 0) {
    return { note: say.ui.shareNothing, link: null }
  }
  const code = encode(ask.saved(), groups)
  if (code === null) {
    return { note: say.ui.shareTooFar, link: null }
  }
  return { note: '', link: linkTo(ask.here(), code) }
}

/** Wire the share panel. */
export const bindShare = (pieces: SharePieces, ask: ShareAsk): void => {
  const show = (note: string, link: string | null): void => {
    pieces.note.textContent = note
    pieces.note.hidden = note === ''
    pieces.link.hidden = link === null
    pieces.link.value = link ?? ''
  }
  // A box moved makes whatever link was shown stand for something else, so the
  // link goes until it is asked for again.
  for (const box of pieces.boxes.values()) {
    box.addEventListener('change', () => {
      show('', null)
      ask.chose(shareChoice(pieces))
    })
  }
  pieces.copy.addEventListener('click', () => {
    const { note, link } = shareState(pieces, ask)
    if (link === null) {
      show(note, null)
      return
    }
    show(ask.say().ui.shareCopied, link)
    ask.copy(link).catch(() => {
      show(ask.say().ui.shareManual, link)
      pieces.link.select()
    })
  })
}

/**
 * Check the boxes a visit opens with.
 *
 * A visit that has a remembered choice opens on it, so that somebody who
 * shares a link the same way every time does not tick the same boxes again.
 * One that has none opens with every part but the language checked, since a
 * link is for the plane and whoever opens it reads the page in their own.
 */
export const openShare = (pieces: SharePieces, chosen: Iterable<ShareGroup> | null = null): void => {
  const want = chosen === null ? SHARED_BY_DEFAULT : new Set(chosen)
  for (const group of SHARE_GROUPS) {
    const box = pieces.boxes.get(group)
    if (box) {
      box.checked = want.has(group)
    }
  }
}

/**
 * The part of a browser's clipboard a link is put on.
 *
 * A browser that has no clipboard to offer has no such object either, which
 * is why the caller may hand over nothing.
 */
export interface Clipboard {
  writeText(text: string): Promise<void>
}

/**
 * Put a link on the clipboard, or refuse.
 *
 * A browser offers the clipboard only to a page it trusts, which leaves the
 * page served over plain HTTP with none at all. Reaching for a clipboard that
 * is not there throws where it is reached for rather than handing back a
 * promise to refuse, and this is an async function so that both refusals
 * arrive the same way: as a promise the caller can catch.
 */
export const putOnClipboard = async (clipboard: Clipboard | undefined, text: string): Promise<void> => {
  if (!clipboard) {
    throw new Error('this browser offers no clipboard')
  }
  await clipboard.writeText(text)
}

/** Which groups the boxes have checked, for a caller that stores the choice. */
export const shareChoice = (pieces: SharePieces): readonly ShareGroup[] => [...checked(pieces)]
