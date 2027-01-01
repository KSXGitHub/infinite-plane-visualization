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
import type { Saved } from './store.ts'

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
  readonly saved: () => Saved
  /** The words the page is speaking. */
  readonly say: () => Say
  /** The address the page is open at, whose fragment a link replaces. */
  readonly here: () => string
  /** Put text on the clipboard, which the browser may refuse. */
  readonly copy: (text: string) => Promise<void>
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

/** Check the boxes a visit opens with, which is every part but the language. */
export const openShare = (pieces: SharePieces): void => {
  for (const group of SHARE_GROUPS) {
    const box = pieces.boxes.get(group)
    if (box) {
      box.checked = SHARED_BY_DEFAULT.has(group)
    }
  }
}
