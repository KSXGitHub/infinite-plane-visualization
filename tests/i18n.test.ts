import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { applySay, type Labelled, type Labels } from '../src/i18n/apply.ts'
import { EN } from '../src/i18n/en.ts'
import { isLang, LANGS, resolve } from '../src/i18n/index.ts'
import type { Say } from '../src/i18n/say.ts'
import { VI } from '../src/i18n/vi.ts'
import { openPage } from './dom.ts'
import { asLong, doing, named, thingName } from '../src/thing.ts'
import { STOPS } from '../src/tour.ts'

/** The groups of words every catalogue holds, each keyed the same way. */
const GROUPS = [
  'ui',
  'unit',
  'readout',
  'horizon',
  'panel',
  'region',
  'place',
  'compass',
  'compassMark',
  'name',
  'state',
] as const

/** The entries of one group of a catalogue, which a test compares by key. */
const entries = (say: Say, group: (typeof GROUPS)[number]): ReadonlyMap<string, unknown> =>
  new Map(Object.entries(say[group]))

describe('the catalogues', () => {
  /**
   * Every catalogue holds the same keys, so no word of the page falls back to
   * another language. The types require this of each catalogue on its own; the
   * test states it of the pair, which is what a reader switching sees.
   */
  test('hold exactly the same keys', () => {
    for (const group of GROUPS) {
      deepStrictEqual([...entries(VI, group).keys()].sort(), [...entries(EN, group).keys()].sort(), group)
    }
  })

  test('hold one note for every tour stop', () => {
    strictEqual(EN.stops.length, STOPS.length)
    strictEqual(VI.stops.length, STOPS.length)
  })

  /** A word left as its English self reads as a gap rather than as a choice. */
  test('translate every word that is not a symbol', () => {
    const symbols = new Set(['cm', 'm', 'km', 'AU', 'g', 'ly', '1 g', 'English', 'Tiếng Việt'])
    const copied: string[] = []
    for (const group of GROUPS) {
      const english = entries(EN, group)
      for (const [key, said] of entries(VI, group)) {
        if (typeof said === 'string' && said === english.get(key) && !symbols.has(said)) {
          copied.push(`${group}.${key}`)
        }
      }
    }
    deepStrictEqual(copied, [])
  })

  /** Each tag is the one `Intl` is asked for, so a wrong one misformats numbers. */
  test('name the language each is written in', () => {
    strictEqual(EN.tag, 'en')
    strictEqual(VI.tag, 'vi')
  })
})

describe('resolve', () => {
  test('speaks the language the panel names', () => {
    strictEqual(resolve('en', ['vi-VN']), EN)
    strictEqual(resolve('vi', ['en-GB']), VI)
  })

  test('follows the browser where the panel says auto', () => {
    strictEqual(resolve('auto', ['vi-VN', 'en']), VI)
    strictEqual(resolve('auto', ['en-GB', 'vi']), EN)
  })

  /** A tag carries a region, which names the same language as the bare tag. */
  test('reads a tag by its language alone', () => {
    strictEqual(resolve('auto', ['VI-vn']), VI)
  })

  test('falls back to English where the browser asks for neither', () => {
    strictEqual(resolve('auto', ['de', 'fr-CA']), EN)
    strictEqual(resolve('auto', []), EN)
    strictEqual(resolve('auto'), EN)
  })

  /** The browser lists its languages in order, and the first one it has wins. */
  test('takes the first language it has', () => {
    strictEqual(resolve('auto', ['de', 'vi', 'en']), VI)
  })
})

describe('isLang', () => {
  test('accepts every choice the control offers', () => {
    for (const lang of LANGS) {
      ok(isLang(lang), lang)
    }
  })

  test('rejects anything else', () => {
    ok(!isLang('fr'))
    ok(!isLang(''))
    ok(!isLang(undefined))
  })
})

describe('thingName', () => {
  test('writes a name on its own', () => {
    strictEqual(thingName(EN, named('gull')), 'Gull')
    strictEqual(thingName(VI, named('gull')), VI.name.gull)
  })

  test('writes what something is doing beside its name', () => {
    strictEqual(thingName(EN, doing('gull', 'resting')), 'Gull, resting')
  })

  test('writes the length of a vessel long enough to report one', () => {
    strictEqual(thingName(EN, asLong('tanker', 240)), 'Tanker, 240 m long')
  })

  /** An aircraft is named by the height it flies at, in both units. */
  test('writes an aircraft by its height', () => {
    strictEqual(thingName(EN, { airliner: true, feet: 35000, metres: 10700 }), 'Airliner at 35,000 ft (10,700 m)')
    strictEqual(thingName(EN, { airliner: false, feet: 2000, metres: 610 }), 'Light aircraft at 2,000 ft (610 m)')
  })

  /** Vietnamese writes a thousands point, which the catalogue's tag decides. */
  test('writes a height the way the language writes numbers', () => {
    ok(thingName(VI, { airliner: true, feet: 35000, metres: 10700 }).includes('35.000'))
  })
})

/** What the markup itself wrote, which an element keeps until it is written. */
const MARKUP = 'as the markup wrote it'

/** An element the applier can write, which notes what it was given. */
class Marked implements Labelled {
  textContent: string | null = MARKUP
  readonly attrs = new Map<string, string>()

  constructor(name: string, key: string) {
    this.attrs.set(name, key)
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value)
  }
}

/** A document holding one element per key, which the applier then walks. */
const marked = (
  says: readonly string[],
  attrs: readonly string[] = [],
): Labels & {
  readonly says: readonly Marked[]
  readonly attrs: readonly Marked[]
} => {
  const one = says.map(key => new Marked('data-say', key))
  const two = attrs.map(key => new Marked('data-say-attr', key))
  return {
    says: one,
    attrs: two,
    querySelectorAll: selector => (selector === '[data-say]' ? one : two),
  }
}

describe('applySay', () => {
  test('writes the word each key names', () => {
    const doc = marked(['title', 'controls'])
    applySay(doc, VI)
    strictEqual(doc.says[0].textContent, VI.ui.title)
    strictEqual(doc.says[1].textContent, VI.ui.controls)
  })

  /** A key no catalogue holds leaves the markup's own English in place. */
  test('leaves an element whose key has no word', () => {
    const doc = marked(['notAKey'])
    applySay(doc, VI)
    strictEqual(doc.says[0].textContent, MARKUP)
  })

  /** A sentence taking a value is no word, so no element can be written from it. */
  test('leaves an element whose key names a sentence', () => {
    const doc = marked(['shaderRejected'])
    applySay(doc, EN)
    strictEqual(doc.says[0].textContent, MARKUP)
  })

  test('writes the attribute a pair names', () => {
    const doc = marked([], ['aria-label:controls'])
    applySay(doc, VI)
    strictEqual(doc.attrs[0].getAttribute('aria-label'), VI.ui.controls)
  })

  /** One element may label several things, which it names as a list of pairs. */
  test('writes every pair an element carries', () => {
    const doc = marked([], ['aria-label:controls title:hide'])
    applySay(doc, EN)
    strictEqual(doc.attrs[0].getAttribute('aria-label'), EN.ui.controls)
    strictEqual(doc.attrs[0].getAttribute('title'), EN.ui.hide)
  })

  /**
   * The applier is given whatever `querySelectorAll` returns, and an element
   * whose key was taken away after it was selected has none to give.
   */
  test('leaves an element carrying no key at all', () => {
    const doc = marked(['title'], ['aria-label:controls'])
    doc.says[0].attrs.delete('data-say')
    doc.attrs[0].attrs.delete('data-say-attr')
    applySay(doc, VI)
    strictEqual(doc.says[0].textContent, MARKUP)
    strictEqual(doc.attrs[0].getAttribute('aria-label'), null)
  })

  test('leaves a pair that names no word', () => {
    const doc = marked([], ['aria-label:notAKey'])
    applySay(doc, EN)
    strictEqual(doc.attrs[0].getAttribute('aria-label'), null)
  })

  /** A pair naming no attribute has nothing to write to, under any name. */
  test('writes nothing for a pair that names no attribute', () => {
    const doc = marked([], [':controls'])
    applySay(doc, EN)
    strictEqual(doc.attrs[0].getAttribute(''), null)
    strictEqual(doc.attrs[0].attrs.size, 1)
  })

  /** A key with no colon names no attribute and no word. */
  test('writes nothing for a key with no attribute at all', () => {
    const doc = marked([], ['title'])
    applySay(doc, EN)
    strictEqual(doc.attrs[0].getAttribute('title'), null)
    strictEqual(doc.attrs[0].attrs.size, 1)
  })
})

/**
 * Every sentence a catalogue builds from values, with a call that marks each
 * value it is given. `holds` names the markers that must reach the sentence;
 * a value the sentence chooses between, such as the direction a horizon lies
 * in, is not one of them.
 */
const SENTENCES: readonly {
  readonly name: string
  readonly said: (say: Say) => string
  readonly holds: readonly string[]
  /**
   * Whether a language may write this sentence as nothing but the values it
   * was given. Vietnamese joins a name to what it is doing with a space,
   * because every state begins with a word that makes the pair one phrase.
   */
  readonly mayJoinAlone?: true
}[] = [
  { name: 'ui.shaderRejected', said: say => say.ui.shaderRejected('WHY'), holds: ['WHY'] },
  { name: 'readout.thing', said: say => say.readout.thing('NAME', ['ONE', 'TWO']), holds: ['NAME', 'ONE', 'TWO'] },
  // English writes the name in lower case, since each one it is given is a
  // common noun, so the marker is lower case too.
  { name: 'readout.underside', said: say => say.readout.underside('name'), holds: ['name'] },
  {
    name: 'readout.doing',
    said: say => say.readout.doing('NAME', 'DOING'),
    holds: ['NAME', 'DOING'],
    mayJoinAlone: true,
  },
  { name: 'readout.away', said: say => say.readout.away('FAR'), holds: ['FAR'] },
  { name: 'readout.fromHere', said: say => say.readout.fromHere('FAR'), holds: ['FAR'] },
  { name: 'readout.aboveEyeLevel', said: say => say.readout.aboveEyeLevel('ANGLE'), holds: ['ANGLE'] },
  { name: 'readout.belowEyeLevel', said: say => say.readout.belowEyeLevel('ANGLE'), holds: ['ANGLE'] },
  { name: 'readout.lookingUp', said: say => say.readout.lookingUp('ANGLE'), holds: ['ANGLE'] },
  { name: 'readout.lookingDown', said: say => say.readout.lookingDown('ANGLE'), holds: ['ANGLE'] },
  { name: 'readout.bluer', said: say => say.readout.bluer('TIMES'), holds: ['TIMES'] },
  { name: 'readout.redder', said: say => say.readout.redder('TIMES'), holds: ['TIMES'] },
  { name: 'readout.ofLength', said: say => say.readout.ofLength('NAME', 'LONG'), holds: ['NAME', 'LONG'] },
  { name: 'readout.skyName', said: say => say.readout.skyName('NAME', 'FAR'), holds: ['NAME', 'FAR'] },
  { name: 'readout.airliner', said: say => say.readout.airliner('FEET', 'METRES'), holds: ['FEET', 'METRES'] },
  {
    name: 'readout.lightAircraft',
    said: say => say.readout.lightAircraft('FEET', 'METRES'),
    holds: ['FEET', 'METRES'],
  },
  { name: 'horizon.earth below', said: say => say.horizon.earth('ANGLE', 'FAR', false), holds: ['ANGLE', 'FAR'] },
  { name: 'horizon.earth above', said: say => say.horizon.earth('ANGLE', 'FAR', true), holds: ['ANGLE', 'FAR'] },
  { name: 'horizon.ceiling', said: say => say.horizon.ceiling('ANGLE'), holds: ['ANGLE'] },
  { name: 'horizon.plane', said: say => say.horizon.plane('Sentence'), holds: [] },
  {
    name: 'horizon.bothInParallel',
    said: say => say.horizon.bothInParallel('EARTH', 'PLANE'),
    holds: ['EARTH', 'PLANE'],
  },
  {
    name: 'horizon.bothInPerspective',
    said: say => say.horizon.bothInPerspective('EARTH', 'PLANE'),
    holds: ['EARTH', 'PLANE'],
  },
  { name: 'panel.belowGround', said: say => say.panel.belowGround('DEEP'), holds: ['DEEP'] },
  { name: 'panel.farther', said: say => say.panel.farther('TIMES'), holds: ['TIMES'] },
  { name: 'panel.visibility', said: say => say.panel.visibility('FAR'), holds: ['FAR'] },
  { name: 'panel.ofStops', said: say => say.panel.ofStops(3, 15), holds: ['3', '15'] },
  {
    name: 'panel.gravityTurnsBack',
    said: say => say.panel.gravityTurnsBack('HIGH', 'FAR'),
    holds: ['HIGH', 'FAR'],
  },
  {
    name: 'panel.performance moving',
    said: say => say.panel.performance('SIZE', 58, 'PARTS'),
    holds: ['SIZE', '58', 'PARTS'],
  },
  { name: 'panel.performance resting', said: say => say.panel.performance('SIZE', null, null), holds: ['SIZE'] },
]

describe('the sentences each catalogue builds', () => {
  /**
   * A translated sentence is a template, and the mistake it invites is to drop
   * one of the values it was given. Each marker must reach the sentence.
   */
  test('carry every value they are given', () => {
    for (const say of [EN, VI]) {
      for (const { name, said, holds } of SENTENCES) {
        const sentence = said(say)
        for (const marker of holds) {
          ok(sentence.includes(marker), `${say.tag} ${name} dropped ${marker}: ${sentence}`)
        }
      }
    }
  })

  /** A sentence that says nothing of its own is a value with no wording round it. */
  test('say something of their own', () => {
    for (const say of [EN, VI]) {
      for (const { name, said, holds, mayJoinAlone } of SENTENCES) {
        if (mayJoinAlone) {
          continue
        }
        let left = said(say)
        for (const marker of holds) {
          left = left.replace(marker, '')
        }
        ok(left.trim().length > 0, `${say.tag} ${name} is nothing but its values`)
      }
    }
  })

  /**
   * English names the underside of a common noun, so the name is written in
   * lower case and the sentence still reads.
   */
  test('write the underside of the ground', () => {
    strictEqual(EN.readout.underside(EN.name.ground), 'Underside of the ground')
    ok(VI.readout.underside(VI.name.ground).includes(VI.name.ground))
  })

  /** The two directions a horizon lies in are different sentences. */
  test('tell a horizon above eye level from one below', () => {
    for (const say of [EN, VI]) {
      ok(say.horizon.earth('A', 'F', true) !== say.horizon.earth('A', 'F', false), say.tag)
    }
  })

  /** At rest there is no frame rate and nothing moving, so neither is written. */
  test('leave out the rate and the parts at rest', () => {
    for (const say of [EN, VI]) {
      const resting = say.panel.performance('SIZE', null, null)
      ok(resting.length < say.panel.performance('SIZE', 58, 'PARTS').length, say.tag)
    }
  })
})

/**
 * One key the markup names, as the English it was written with beside it.
 *
 * `wrote` is nothing where the markup left the attribute out, which leaves
 * the element saying nothing at all until a catalogue is applied.
 */
interface Named {
  readonly where: string
  readonly key: string
  readonly wrote: string | null
}

/** The markup wraps a long sentence over several lines, which renders as one space. */
const squeezed = (text: string | null): string | null => text?.replaceAll(/\s+/g, ' ').trim() ?? null

/** Every key the markup names, whether it says a word or labels something. */
const namedIn = (doc: Document): readonly Named[] => {
  const found: Named[] = []
  for (const node of doc.querySelectorAll('[data-say]')) {
    const key = node.getAttribute('data-say') ?? ''
    found.push({ where: `data-say="${key}"`, key, wrote: squeezed(node.textContent) })
  }
  for (const node of doc.querySelectorAll('[data-say-attr]')) {
    for (const pair of (node.getAttribute('data-say-attr') ?? '').split(' ')) {
      const [attribute, key] = pair.split(':')
      found.push({ where: `data-say-attr="${pair}"`, key: key ?? '', wrote: node.getAttribute(attribute ?? '') })
    }
  }
  return found
}

describe('the keys the markup names', () => {
  /** A key outliving its entry leaves that element saying the markup's own English for good. */
  test('name a word the English catalogue holds', () => {
    const page = openPage()
    for (const { where, key } of namedIn(page.doc)) {
      ok(typeof Reflect.get(EN.ui, key) === 'string', `${where} names no word`)
    }
    page.close()
  })

  /**
   * A reader sees what the markup wrote until the catalogue is applied, so
   * the two say the same thing. An element the markup wrote nothing into says
   * nothing until then, which is the markup's to choose and no mismatch.
   */
  test('are written with the words the English catalogue holds', () => {
    const page = openPage()
    for (const { where, key, wrote } of namedIn(page.doc)) {
      if (wrote !== null) {
        strictEqual(wrote, Reflect.get(EN.ui, key), where)
      }
    }
    page.close()
  })
})

describe('a control that carries a symbol and a word', () => {
  /**
   * A catalogue is applied by writing an element's text, which would take
   * away anything else that element holds. So a word that sits beside a
   * symbol is in an element of its own, and the key is on that element
   * rather than on the control.
   */
  test('keeps its key off whatever holds the symbol', () => {
    const page = openPage()
    for (const node of page.doc.querySelectorAll('[data-say]')) {
      // What is counted rather than compared is the number of symbols, since
      // a failed comparison of two elements is one nobody can read.
      strictEqual(node.querySelectorAll('svg').length, 0, `${node.getAttribute('data-say')} would lose a symbol`)
    }
    page.close()
  })

  /** Both halves are what such a control is: a symbol the eye finds, and a word. */
  test('carries both of them', () => {
    const page = openPage()
    const both = [...page.doc.querySelectorAll('.both')]
    ok(both.length > 0, 'the page holds no such control')
    for (const node of both) {
      ok(node.querySelector('svg.ic'), `${node.id} carries no symbol`)
      ok(node.querySelector('[data-say]'), `${node.id} carries no word`)
    }
    page.close()
  })
})
