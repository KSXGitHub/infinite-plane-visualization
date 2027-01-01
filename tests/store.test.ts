import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { KEY, load, parse, save, type Saved, shelf, shelfFor, type Shelf, written } from '../src/store.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { SHARED_BY_DEFAULT } from '../src/share.ts'
import { STOPS } from '../src/tour.ts'
import { openPage } from './dom.ts'

/** A sandbox with the given fields changed, so a test can state only what it needs. */
const sandbox = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

/** A shelf a test can read back, and tell apart from one the browser refused. */
class Memory implements Shelf {
  readonly held = new Map<string, string>()
  reads = 0
  writes = 0

  getItem(key: string): string | null {
    this.reads++
    return this.held.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.writes++
    this.held.set(key, value)
  }
}

/** A shelf that refuses every call, as a browser does where storage is off. */
const refused: Shelf = {
  getItem(): string | null {
    throw new Error('the browser refused the shelf')
  },
  setItem(): void {
    throw new Error('the browser refused the shelf')
  },
}

/** A stored sandbox with the given fields changed, as a string. */
const stored = (fields: Record<string, unknown> = {}, lang: unknown = 'vi'): string =>
  JSON.stringify({ state: { ...initial(), ...fields }, lang })

/**
 * A stored sandbox with one field written as the given JSON text.
 *
 * `JSON.stringify` writes an infinity as `null`, so a stored infinity can only
 * be written as the text that reads back as one.
 */
const storedText = (key: keyof Sandbox, json: string): string =>
  stored().replace(new RegExp(`"${key}":[^,}]+`), `"${key}":${json}`)

describe('KEY', () => {
  /**
   * Every page opened from a `file:` URL shares one store, whichever directory
   * it sits in, so a name short enough to be another page's is the fault to
   * pin.
   */
  test('names this page and nothing shorter', () => {
    ok(KEY.includes('infinite-plane-visualization'), KEY)
    ok(KEY.split('.').length > 3, KEY)
  })

  /** A later format reads its own name, not the one a reader already holds. */
  test('carries the version of what it holds', () => {
    ok(/\.v\d+$/.test(KEY), KEY)
  })
})

describe('parse', () => {
  test('reads back a sandbox it wrote', () => {
    const state = sandbox({ x: -412.5, h: -6, yaw: 211, world: 2, g: 1.5e14, air: 0.4, stop: 7, names: 1 })
    const read = parse(written({ state, lang: 'vi', share: ['view', 'ui'] }))
    deepStrictEqual(read, { state, lang: 'vi', share: ['view', 'ui'] })
  })

  test('reads nothing from nothing', () => {
    strictEqual(parse(null), null)
  })

  test('reads nothing from text that is not JSON', () => {
    strictEqual(parse('{'), null)
    strictEqual(parse(''), null)
  })

  /** A sandbox is an object of fields, so anything else describes no sandbox. */
  test('reads nothing from JSON that is not an object', () => {
    strictEqual(parse('null'), null)
    strictEqual(parse('7'), null)
    strictEqual(parse('"a sandbox"'), null)
    strictEqual(parse('[]'), null)
    strictEqual(parse('{"state": [], "lang": "en"}'), null)
    strictEqual(parse('[{"state": {}, "lang": "en"}]'), null)
    strictEqual(parse('{"state": null, "lang": "en"}'), null)
    strictEqual(parse('{"lang": "en"}'), null)
  })

  test('reads nothing where the language is not one the page speaks', () => {
    strictEqual(parse(stored({}, 'fr')), null)
    strictEqual(parse(stored({}, 7)), null)
    strictEqual(parse(JSON.stringify({ state: initial() })), null)
  })

  /** A field outside what the panel can set is a sandbox the page never wrote. */
  test('reads nothing where a field is out of range', () => {
    for (const out of [
      { pitch: 91 },
      { pitch: -91 },
      { fov: 0 },
      { fov: 116 },
      { b: -0.1 },
      { b: 1.1 },
      { D: 0 },
      { D: -1 },
      { g: -1 },
      { air: -0.1 },
      { air: 1.1 },
      { world: 3 },
      { stop: -1 },
      { stop: STOPS.length },
      { stop: 1.5 },
    ]) {
      strictEqual(parse(stored(out)), null, JSON.stringify(out))
    }
  })

  test('reads nothing where a number is not one the arithmetic can use', () => {
    for (const out of [{ x: 'far' }, { z: null }, { h: Number.NaN }, { yaw: null }, { Fy: 'up' }, { fov: '60' }]) {
      strictEqual(parse(stored(out)), null, JSON.stringify(out))
    }
  })

  /**
   * A number too large for a double reads back as an infinity, which every
   * distance and angle on the page turns into a frame of nothing.
   */
  test('reads nothing where a number is an infinity', () => {
    strictEqual(parse(storedText('x', '1e999')), null)
    strictEqual(parse(storedText('x', '-1e999')), null)
    strictEqual(parse(storedText('yaw', '1e999')), null)
    strictEqual(parse(storedText('g', '1e999')), null)
    strictEqual(parse(storedText('D', '1e999')), null)
  })

  /**
   * A sandbox stored before the painted square's outline became paint still
   * names the switch it had for it. A field the page no longer keeps is read
   * past rather than held against the rest, since the rest is still a sandbox
   * somebody chose.
   */
  test('reads back a sandbox naming a switch the page no longer has', () => {
    const read = parse(stored({ sq: 1, x: 4321 }))
    ok(read !== null, 'the stored sandbox was thrown away')
    strictEqual(read.state.x, 4321)
    strictEqual(Object.hasOwn(read.state, 'sq'), false, 'the switch came back with it')
  })

  test('reads nothing where a switch is neither on nor off', () => {
    for (const out of [{ eye: 2 }, { ball: true }, { move: '1' }, { auto: null }, { min: -1 }]) {
      strictEqual(parse(stored(out)), null, JSON.stringify(out))
    }
  })

  /**
   * Where the viewer stands, which way they face, how high their eye is and
   * whether they look up or down are all read back, so that a page opened
   * again opens where it was left rather than back at the first tour stop.
   */
  test('reads back where the viewer was standing and looking', () => {
    const viewer = { x: -412.5, z: 1870.25, h: 32.75, yaw: -17.142857142857142, pitch: -13.5 }
    const read = parse(stored(viewer))
    ok(read !== null)
    for (const key of ['x', 'z', 'h', 'yaw', 'pitch'] as const) {
      strictEqual(read.state[key], viewer[key], key)
    }
  })

  /** The wind is read back against the span its slider covers. */
  test('reads nothing where the wind is outside what the slider blows', () => {
    for (const out of [{ wind: -1 }, { wind: 40 }, { windFrom: -10 }, { windFrom: 361 }]) {
      strictEqual(parse(stored(out)), null, JSON.stringify(out))
    }
  })

  /** The grid is read back against the ones the page draws. */
  test('reads nothing where the grid is not one the page draws', () => {
    for (const out of [{ grid: 4 }, { grid: -1 }, { grid: '3' }, { grid: 1.5 }, { grid: null }]) {
      strictEqual(parse(stored(out)), null, JSON.stringify(out))
    }
  })

  /** A folded list is read back against the sections the panel draws. */
  test('reads nothing where the folded list names anything else', () => {
    for (const out of [
      { folded: 'trains' },
      { folded: 'sky trains' },
      { folded: ' ' },
      { folded: 0 },
      { folded: null },
    ]) {
      strictEqual(parse(stored(out)), null, JSON.stringify(out))
    }
  })

  test('reads back the folded list it wrote', () => {
    const read = parse(stored({ folded: 'ground sky' }))
    ok(read !== null)
    strictEqual(read.state.folded, 'ground sky')
  })

  /** A field the stored sandbox never had is a sandbox written by something else. */
  test('reads nothing where a field is missing', () => {
    const whole: Record<string, unknown> = { ...initial() }
    for (const key of Object.keys(whole)) {
      const { [key]: dropped, ...rest } = whole
      strictEqual(parse(JSON.stringify({ state: rest, lang: 'en' })), null, key)
    }
  })

  /** A field the page does not know is one a later version wrote, and is left. */
  test('reads a sandbox carrying a field it does not know', () => {
    const read = parse(stored({ somethingNew: 'later' }))
    ok(read !== null)
    deepStrictEqual(read.state, initial())
  })
})

describe('load', () => {
  test('reads the sandbox the shelf holds, under the page’s own name', () => {
    const memory = new Memory()
    const saved: Saved = { state: sandbox({ h: 900 }), lang: 'en', share: ['world'] }
    memory.held.set(KEY, written(saved))
    deepStrictEqual(load(memory), saved)
  })

  test('reads nothing from a shelf holding none', () => {
    strictEqual(load(new Memory()), null)
  })

  /** A browser may refuse the shelf outright, which leaves the page to open fresh. */
  test('reads nothing from a shelf that refuses', () => {
    strictEqual(load(refused), null)
  })
})

describe('save', () => {
  test('writes under the page’s own name', () => {
    const memory = new Memory()
    save(memory, 'a sandbox')
    strictEqual(memory.held.get(KEY), 'a sandbox')
  })

  /** A write throws where the quota is full, which the page goes on without. */
  test('goes on where the shelf refuses the write', () => {
    save(refused, 'a sandbox')
  })
})

describe('shelf', () => {
  /**
   * Reaching for `localStorage` throws rather than answering where the browser
   * has storage turned off. It has to answer here, so that the page opens
   * either way.
   */
  test('gives one that keeps nothing where the browser refuses', () => {
    const refusing = shelf()
    refusing.setItem(KEY, 'a sandbox')
    strictEqual(refusing.getItem(KEY), null)
  })

  test('gives the browser’s own shelf where there is one', () => {
    const memory = new Memory()
    Reflect.set(globalThis, 'window', { localStorage: memory })
    try {
      strictEqual(shelf(), memory)
    } finally {
      Reflect.deleteProperty(globalThis, 'window')
    }
  })
})

/**
 * Where a visit keeps what it does, which is the browser's own store unless it
 * arrived on a share link. A visit from a link keeps what it does only while
 * the page is open, so the reader's own sandbox from their last visit is still
 * there when they next open the page without a link.
 */
describe('the shelf a visit keeps what it does on', () => {
  test("keeps a visit from a link away from the browser's own store", () => {
    const page = openPage()
    shelf().setItem(KEY, 'what the last visit left')
    const passing = shelfFor(true)
    passing.setItem(KEY, 'what this visit did')
    strictEqual(passing.getItem(KEY), 'what this visit did')
    strictEqual(shelf().getItem(KEY), 'what the last visit left')
    page.close()
  })

  test("keeps a visit with no link in the browser's own store", () => {
    const page = openPage()
    shelfFor(false).setItem(KEY, 'what this visit did')
    strictEqual(shelf().getItem(KEY), 'what this visit did')
    page.close()
  })

  /** A shelf that lasts only while the page is open holds nothing at first. */
  test('starts a visit from a link with nothing on its shelf', () => {
    const page = openPage()
    shelf().setItem(KEY, 'what the last visit left')
    strictEqual(shelfFor(true).getItem(KEY), null)
    page.close()
  })
})

describe('the share panel’s own choice', () => {
  /**
   * The choice is kept for convenience, so that somebody who shares a link the
   * same way every time does not tick the same boxes again.
   */
  test('reads back the groups it wrote', () => {
    const state = sandbox({ h: 3 })
    const read = parse(written({ state, lang: 'en', share: ['view', 'life'] }))
    deepStrictEqual(read?.share, ['view', 'life'])
  })

  test('reads back a choice of nothing as a choice of nothing', () => {
    const read = parse(written({ state: sandbox({}), lang: 'en', share: [] }))
    deepStrictEqual(read?.share, [])
  })

  /** A record stored before the choice was kept is still a sandbox somebody chose. */
  test('starts from the groups a first visit has where the record names none', () => {
    const read = parse(JSON.stringify({ state: sandbox({ h: 5 }), lang: 'en' }))
    ok(read, 'a record without a share choice was rejected')
    deepStrictEqual([...read.share], [...SHARED_BY_DEFAULT])
  })

  /**
   * A sandbox is rejected whole where a field of it fails, because half a
   * setup is a sandbox nobody chose. This one falls back on its own, since the
   * groups a first visit starts with are a choice somebody could have made.
   */
  test('keeps the sandbox where the stored choice makes no sense', () => {
    for (const broken of ['view', 42, null, ['view', 'nonsense'], [7], {}]) {
      const read = parse(JSON.stringify({ state: sandbox({ h: 5 }), lang: 'en', share: broken }))
      ok(read, `a share choice of ${JSON.stringify(broken)} threw the sandbox away`)
      deepStrictEqual([...read.share], [...SHARED_BY_DEFAULT], `a share choice of ${JSON.stringify(broken)}`)
    }
  })

  /** A group named twice is one group, since the boxes are either checked or not. */
  test('keeps one of a group the record names twice', () => {
    const read = parse(JSON.stringify({ state: sandbox({ h: 5 }), lang: 'en', share: ['ui', 'ui', 'view'] }))
    deepStrictEqual(read?.share, ['ui', 'view'])
  })
})
