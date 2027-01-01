/**
 * Putting what the page made on the reader's clipboard.
 *
 * A browser offers the clipboard only to a page it trusts, which leaves a
 * page served over plain HTTP with none at all, and it takes a write only
 * from a press the reader made. Reaching for a clipboard that is not there
 * throws where it is reached for rather than handing back a promise to
 * refuse, so both of these are async functions: every refusal arrives the
 * same way, as a promise the caller can catch, and what the reader is told
 * about it is then one sentence in one place.
 */

/** The part of a clipboard that takes text, such as a link. */
export interface TextClipboard {
  writeText(text: string): Promise<void>
}

/** The part of a clipboard that takes a thing of a named kind, such as a picture. */
export interface ItemClipboard {
  write(items: readonly ClipboardItem[]): Promise<void>
}

/** Put a link on the clipboard, or refuse. */
export const putTextOnClipboard = async (clipboard: TextClipboard | undefined, text: string): Promise<void> => {
  if (!clipboard) {
    throw new Error('this browser offers no clipboard')
  }
  await clipboard.writeText(text)
}

/**
 * The picture as the one thing a clipboard is offered, named by its own kind.
 *
 * A browser too old to have `ClipboardItem` has no such constructor to call,
 * and the call throws, which is the refusal the caller is written for.
 */
export const pictureItem = (picture: Blob): ClipboardItem => new ClipboardItem({ [picture.type]: picture })

/**
 * Put a picture on the clipboard, or refuse.
 *
 * What a clipboard takes besides text is an item saying what kind of thing it
 * holds. Firefox takes exactly one item a write and refuses a list of more,
 * so one is what this offers.
 */
export const putPictureOnClipboard = async (
  clipboard: ItemClipboard | undefined,
  picture: Blob,
  item: (picture: Blob) => ClipboardItem = pictureItem,
): Promise<void> => {
  if (!clipboard) {
    throw new Error('this browser offers no clipboard')
  }
  await clipboard.write([item(picture)])
}
