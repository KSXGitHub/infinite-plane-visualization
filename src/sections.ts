/**
 * The sections the controls panel is divided into, each of which folds away
 * on its own.
 *
 * The page remembers which are folded, so a name here is written to the
 * store and read back from it. Renaming one drops whatever a reader had
 * folded under the old name, and no error says so.
 */

/** The sections, in the order the panel draws them. */
export const SECTIONS = [
  'ground',
  'grid',
  'height',
  'fov',
  'camera',
  'views',
  'gravity',
  'air',
  'wind',
  'life',
  'sky',
  'overlays',
  'drawing',
] as const

/** One section of the controls panel. */
export type Section = (typeof SECTIONS)[number]

/**
 * What the panel once drew as a section of its own, which a store or a share
 * link written before it went still names.
 *
 * A name stays here rather than going, because a stored sandbox naming
 * anything the page cannot read is thrown away whole, and a share code gives
 * one bit to each name `FOLDS` holds, in that order: dropping a name would
 * move every bit after it one place along, and every link already shared
 * would read back as a different setup. A name here is read and then left out
 * of what is written next, since the panel has no such section to fold.
 */
const RETIRED = ['share'] as const

/** Every name a stored fold list may hold, in the order a code writes them. */
export const FOLDS = [...SECTIONS, ...RETIRED] as const

/** One name a stored fold list may hold. */
export type Fold = (typeof FOLDS)[number]

const DRAWN: ReadonlySet<string> = new Set(SECTIONS)

const KNOWN: ReadonlySet<string> = new Set(FOLDS)

/** Whether a string names a section the panel draws. */
export const isSection = (value: unknown): value is Section => typeof value === 'string' && DRAWN.has(value)

/** Whether a string names something a stored fold list may hold. */
export const isFold = (value: unknown): value is Fold => typeof value === 'string' && KNOWN.has(value)

/**
 * What a stored list names, or nothing where it names anything the page has
 * never drawn.
 *
 * A name the list repeats is read back once, so that what is written and what
 * is read agree however the list was produced.
 */
export const readFolded = (text: string): Set<Fold> | null => {
  const folded = new Set<Fold>()
  if (text === '') {
    return folded
  }
  for (const name of text.split(' ')) {
    if (!isFold(name)) {
      return null
    }
    folded.add(name)
  }
  return folded
}

/**
 * What a set of folded sections is stored as, in the order they are drawn.
 *
 * Only a section the panel draws is written, so a name the panel no longer
 * draws, read back from an older store, is left out of the list written next.
 */
export const writeFolded = (folded: ReadonlySet<Fold>): string => SECTIONS.filter(name => folded.has(name)).join(' ')
