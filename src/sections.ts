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
  'share',
] as const

/** One section of the controls panel. */
export type Section = (typeof SECTIONS)[number]

const KNOWN: ReadonlySet<string> = new Set(SECTIONS)

/** Whether a string names a section. */
export const isSection = (value: unknown): value is Section => typeof value === 'string' && KNOWN.has(value)

/**
 * The sections a stored list names, or nothing where it names anything else.
 *
 * A name the list repeats is read back once, so that what is written and what
 * is read agree however the list was produced.
 */
export const readFolded = (text: string): Set<Section> | null => {
  const folded = new Set<Section>()
  if (text === '') {
    return folded
  }
  for (const name of text.split(' ')) {
    if (!isSection(name)) {
      return null
    }
    folded.add(name)
  }
  return folded
}

/** What a set of folded sections is stored as, in the order they are drawn. */
export const writeFolded = (folded: ReadonlySet<Section>): string => SECTIONS.filter(name => folded.has(name)).join(' ')
