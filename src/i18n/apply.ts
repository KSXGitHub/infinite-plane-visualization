/**
 * Put a catalogue's words into the page.
 *
 * Each element the page labels carries `data-say`, the key of what it says,
 * and one that labels something else carries `data-say-attr` as
 * `attribute:key`. Only `textContent` and `setAttribute` are written, so no
 * word of a catalogue can bring markup with it.
 *
 * Where a run of text sits beside something the markup keeps, such as a key
 * cap or a link, the run is its own element with its own key, rather than the
 * catalogue carrying the markup between them.
 */

import type { Say, Ui } from './say.ts'

/** The part of an element the applier reads and writes. */
export interface Labelled {
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  textContent: string | null
}

/** The part of a document the applier walks. */
export interface Labels {
  querySelectorAll(selector: string): Iterable<Labelled>
}

/**
 * The word a key names, or nothing where the catalogue has no such word.
 *
 * A key that names one of the sentences taking a value has no word to give,
 * since no element can carry a value, and reads as no word at all.
 */
const word = (ui: Ui, key: string): string | null => {
  const found: unknown = Reflect.get(ui, key)
  return typeof found === 'string' ? found : null
}

/**
 * Write every `data-say` and `data-say-attr` the document holds.
 *
 * A key the catalogue does not hold is left as the markup wrote it, which is
 * English, so a key that outlives its entry reads as stale rather than as
 * nothing at all.
 */
export const applySay = (root: Labels, say: Say): void => {
  for (const node of root.querySelectorAll('[data-say]')) {
    const said = word(say.ui, node.getAttribute('data-say') ?? '')
    if (said !== null) {
      node.textContent = said
    }
  }
  for (const node of root.querySelectorAll('[data-say-attr]')) {
    for (const pair of (node.getAttribute('data-say-attr') ?? '').split(' ')) {
      const [attribute, key] = pair.split(':')
      const said = word(say.ui, key ?? '')
      if (attribute !== undefined && attribute !== '' && said !== null) {
        node.setAttribute(attribute, said)
      }
    }
  }
}
