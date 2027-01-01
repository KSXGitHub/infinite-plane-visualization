import { deepStrictEqual, ok } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { openPage } from './dom.ts'

/**
 * The words a content blocker's lists sweep up in bulk, and how many generic
 * filters began with each.
 *
 * A generic filter is one that names an id or a class and no site, so it
 * hides that name on every page a reader opens, this one included. The counts
 * are of `###name` and `##.name` filters on 1 January 2027 across EasyList,
 * EasyPrivacy, Fanboy's Social, Fanboy's Annoyance, and uBlock Origin's own
 * filters, privacy, badware, quick-fixes, unbreak, annoyances-others and
 * annoyances-cookies. They are a measure of the neighbourhood rather than of
 * this page: `###sharebox` and `###sharelink` were in two of those lists and
 * hid the share dialog outright for a reader who had them on, which is what
 * this check exists to stop happening again.
 *
 * `ad` is left out although it is the largest of all, because a name such as
 * `address` would trip it and the page has no name beginning with `ad` for
 * any other reason.
 */
const SWEPT: readonly (readonly [string, number, number])[] = [
  ['ads', 352, 808],
  ['advert', 166, 411],
  ['banner', 97, 158],
  ['cookie', 2331, 1885],
  ['follow', 70, 93],
  ['newsletter', 75, 215],
  ['popup', 55, 45],
  ['share', 287, 799],
  ['social', 495, 940],
  ['sponsor', 80, 149],
  ['widget', 32, 316],
]

/** Which of the names given begin with a word those lists sweep up. */
const swept = (names: Iterable<string>): readonly string[] => [
  ...new Set([...names].filter(name => SWEPT.some(([word]) => name.startsWith(word)))),
]

/** Every id and every class the markup writes. */
const namesIn = (doc: Document): readonly string[] => {
  const found: string[] = []
  for (const node of doc.querySelectorAll('[id], [class]')) {
    for (const name of [node.id, ...node.classList]) {
      if (name !== '') {
        found.push(name)
      }
    }
  }
  return found
}

describe('swept', () => {
  test('names what begins with one of the words the lists sweep up', () => {
    deepStrictEqual(swept(['sharebox', 'socialrow', 'cookiebar']), ['sharebox', 'socialrow', 'cookiebar'])
  })

  test('names nothing else', () => {
    deepStrictEqual(swept(['setupbox', 'picturebox', 'gl', 'mini', 'chrome']), [])
  })

  /** A word inside a name is no trouble: a filter names the whole id or class. */
  test('reads each name from its start', () => {
    deepStrictEqual(swept(['setuplink', 'offshare']), [])
  })
})

describe('the names the markup writes', () => {
  /**
   * An id or a class beginning with one of these is hidden on every site by
   * lists a reader may well have on, whatever it means here, and the page
   * gives no sign of why it vanished.
   */
  test('carry nothing a blocking list sweeps up', () => {
    const page = openPage()
    deepStrictEqual(swept(namesIn(page.doc)), [])
    page.close()
  })

  /** A check over no names at all finds nothing wrong, so there are names. */
  test('are there to be read at all', () => {
    const page = openPage()
    ok(namesIn(page.doc).length > 50)
    page.close()
  })
})
