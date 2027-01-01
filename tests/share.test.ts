import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { LANGS } from '../src/i18n/index.ts'
import { decode, encode, SHARE_GROUPS, SHARED_BY_DEFAULT, type ShareGroup } from '../src/share.ts'
import { SECTIONS } from '../src/sections.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { go, STOPS } from '../src/tour.ts'
import type { Shareable } from '../src/store.ts'

const ALL: ReadonlySet<ShareGroup> = new Set(SHARE_GROUPS)

/** A setup with the given fields changed, so a test can state only what it needs. */
const saved = (fields: Setup = {}, lang: Shareable['lang'] = 'en'): Shareable => ({
  state: Object.assign(initial(), fields),
  lang,
})

/** The code for a setup, which every test here expects to exist. */
const coded = (from: Shareable, groups: ReadonlySet<ShareGroup> = ALL): string => {
  const code = encode(from, groups)
  ok(code !== null, 'that setup has no code')
  return code
}

/** The setup a code describes, which every test here expects to read back. */
const back = (code: string): Shareable => {
  const read = decode(code)
  ok(read.ok, `that code did not read back: ${read.ok ? '' : read.why}`)
  return read.saved
}

/** Three bytes as the four characters they are written as. */
const digitsFor = (bytes: readonly number[]): string => {
  const held = (bytes[0] << 16) | (bytes[1] << 8) | bytes[2]
  return [18, 12, 6, 0].map(shift => DIGITS[(held >>> shift) & 63]).join('')
}

/**
 * A setup read field by field, which is how a test walks every field without
 * naming each one.
 */
const fieldsOf = (state: Sandbox): Record<string, unknown> => ({ ...state })

/** The digits a code is written in, which are the ones no link mangles. */
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

describe('a share code', () => {
  /**
   * A link has to be short enough to paste anywhere, which is what the whole
   * layout is for. 68 characters is the whole setup, the language included.
   */
  test('is 68 characters long', () => {
    strictEqual(coded(saved()).length, 68)
    strictEqual(coded(saved(), SHARED_BY_DEFAULT).length, 68)
  })

  test('is written in the digits no link mangles', () => {
    for (const digit of coded(saved())) {
      ok(DIGITS.includes(digit), `a code holds ${digit}`)
    }
  })

  /** One setup has one code, so a code read back and written again is the same. */
  test('stands for one setup only', () => {
    const code = coded(saved({ x: 12, yaw: 33, g: 4 }))
    strictEqual(coded(back(code)), code)
  })

  /**
   * The page compares some fields against a landmark exactly: gravity against
   * zero, the camera against the eye and against parallel, the pitch against
   * level and straight down. A code that moved one of those by a hair would
   * open on a different view from the one shared.
   */
  test('carries each landmark a view is compared against unchanged', () => {
    for (const [key, value] of [
      ['g', 0],
      ['g', 1],
      ['b', 0],
      ['b', 1],
      ['pitch', 0],
      ['pitch', -90],
      ['pitch', 90],
      ['h', 0],
      ['Fy', 0],
      ['yaw', 0],
      ['yaw', 90],
      ['yaw', 180],
      ['yaw', 270],
      ['air', 0],
      ['air', 1],
      ['wind', 0],
    ] as const satisfies readonly (readonly [keyof Sandbox, number])[]) {
      const state = Object.assign(initial(), { [key]: value })
      strictEqual(fieldsOf(back(coded({ state, lang: 'en' })).state)[key], value, `${key} moved`)
    }
  })

  /**
   * Every tour stop is a setup the page itself produces, so each has to come
   * back close enough that the panel would accept it and the view would look
   * the same. A field is stored to a fixed number of bits, so a value between
   * two of them comes back as the nearer one, and the widest of those steps is
   * the grid's ink, whose twelve bits cover its range a part in a thousand at
   * a time.
   */
  test('carries every tour stop back within a part in a thousand', () => {
    for (let stop = 0; stop < STOPS.length; stop++) {
      const state = initial()
      go(state, stop, true)
      const read = back(coded({ state, lang: 'vi' }, ALL))
      strictEqual(read.lang, 'vi', `stop ${stop} lost the language`)
      const were = fieldsOf(state)
      const came = fieldsOf(read.state)
      for (const key of Object.keys(were)) {
        const was = were[key]
        const now = came[key]
        if (typeof was !== 'number' || typeof now !== 'number') {
          strictEqual(now, was, `stop ${stop} changed ${key}`)
          continue
        }
        // A bearing is folded into one turn, so a yaw given as a negative
        // number comes back as the same bearing counted the other way.
        const turned = key === 'yaw' ? ((was % 360) + 360) % 360 : was
        const off = Math.abs(now - turned) / Math.max(1e-9, Math.abs(turned))
        ok(off < 1e-3, `stop ${stop} moved ${key} from ${turned} to ${now}`)
      }
    }
  })

  /**
   * Each slider can be set to either end, and either end has to have a code,
   * because a scale read back a hair outside its own bounds is not a sandbox
   * the page would accept.
   */
  test('has a code for either end of every slider', () => {
    for (const fields of [
      { fov: 0.1 },
      { fov: 115 },
      { gridInk: 0.25 },
      { gridInk: 3 },
      { air: 0 },
      { air: 1 },
      { b: 0 },
      { b: 1 },
      { pitch: -90 },
      { pitch: 90 },
      { windFrom: 0 },
      { windFrom: 360 },
      { mapZoom: -4 },
      { mapZoom: 4 },
      { stop: 0 },
      { stop: STOPS.length - 1 },
    ] as const) {
      ok(encode(saved(fields), ALL) !== null, `${JSON.stringify(fields)} has no code`)
    }
  })

  /**
   * A value between two of the steps a field is stored to comes back as the
   * nearer step rather than the one below it. The isometric pitch is the case
   * that shows it, sitting two thirds of the way between two steps of the
   * 1/65536 of a degree the pitch is stored to.
   */
  test('carries a value between two steps back as the nearer step', () => {
    const step = 1 / 65536
    for (const pitch of [-35.264, -35.264 + step / 2.9, 12.345678, -0.5 * step]) {
      const now = back(coded(saved({ pitch }))).state.pitch
      ok(Math.abs(now - pitch) <= step / 2 + 1e-12, `a pitch of ${pitch} came back as ${now}`)
    }
  })

  /**
   * A bearing given as a negative number is the same bearing counted the other
   * way round, so it is carried as that rather than as a negative one, which
   * no number of bits can hold.
   */
  test('folds a bearing given the other way round into one turn', () => {
    for (const [yaw, turned] of [
      [-20, 340],
      [-1, 359],
      [-360, 0],
      [-450, 270],
      [720, 0],
      [400, 40],
    ] as const) {
      const now = back(coded(saved({ yaw }))).state.yaw
      ok(Math.abs(now - turned) < 1e-3, `a bearing of ${yaw} came back as ${now} rather than ${turned}`)
    }
  })

  /** A group left out comes back as the setup the page opens with. */
  test('leaves out the groups the sharer left out', () => {
    const mine = saved({ x: 900, stars: 0, eye: 0, shut: 1 }, 'vi')
    const read = back(coded(mine, new Set<ShareGroup>(['view'])))
    strictEqual(read.state.x, 900)
    strictEqual(read.state.stars, initial().stars)
    strictEqual(read.state.eye, initial().eye)
    strictEqual(read.state.shut, initial().shut)
    strictEqual(read.lang, 'auto')
  })

  test('says which groups it carried', () => {
    const groups = new Set<ShareGroup>(['world', 'ui'])
    const read = decode(coded(saved(), groups))
    ok(read.ok)
    deepStrictEqual([...read.groups].sort(), [...groups].sort())
  })

  /** The language is the one part a link leaves out unless it is asked for. */
  test('leaves the language out by default', () => {
    ok(!SHARED_BY_DEFAULT.has('lang'))
    for (const group of SHARE_GROUPS) {
      ok(group === 'lang' || SHARED_BY_DEFAULT.has(group), `${group} is left out by default`)
    }
  })

  test('carries each language the page offers', () => {
    for (const lang of LANGS) {
      strictEqual(back(coded(saved({}, lang))).lang, lang)
    }
  })

  /**
   * The panel writes which sections are folded as the text `src/sections.ts`
   * reads back, so a sandbox holding anything else is one no panel wrote. Such
   * a setup is shared as one with nothing folded rather than having no code at
   * all, since which sections a reader had folded says nothing about the plane.
   */
  test('shares a fold it cannot read as nothing folded', () => {
    strictEqual(back(coded(saved({ folded: 'not a list of sections' }))).state.folded, '')
  })

  /**
   * A code written by the page at commit 9ae0ac3, while the painted square's
   * outline was still drawn over the frame and switched by a field of the
   * sandbox, for a setup 4,321 m east at the sixth tour stop, read in
   * Vietnamese, with the four overlay switches set off, on, off, on.
   *
   * The slot that switch filled is kept in a code rather than dropped, so
   * every field written after it is read where it was written: the two
   * switches after it would come back the other way round otherwise.
   */
  const BEFORE_THE_PAINT = 'A_RYcIAAAAAAA_2ZmaBbBbVAAA60UAAD-AAAAAAAAAOO0AAAAAAAAijXj39QAAgqAHqA'

  test('reads back a link written before the square was painted', () => {
    const read = back(BEFORE_THE_PAINT)
    strictEqual(read.state.x, 4321)
    strictEqual(read.state.eye, 0)
    strictEqual(read.state.ball, 0)
    strictEqual(read.state.full, 1)
    strictEqual(read.state.stop, 5)
    strictEqual(read.lang, 'vi')
  })

  /**
   * A code written by the page at commit 24bf11d, while the controls panel
   * still drew a Share section of its own, for a setup 4,321 m east with the
   * Ground section and the Share section folded.
   */
  const BEFORE_THE_DIALOG = 'A_RYcIAAAAAAA_2ZmaBbBbVAAA60UAAD-AAAAAAAAAOO0AAAAAAAAijXj3_kACgBAqEg'

  /**
   * The fold list gives one bit to each name `src/sections.ts` lists, in that
   * order, so a name dropped from the list takes every bit after it one place
   * along and every link already shared reads back as a different setup. The
   * name of a section the panel no longer draws stays in the list, and what it
   * stood for comes back folded nowhere.
   */
  test('reads back a link written before the Share section left the panel', () => {
    const read = back(BEFORE_THE_DIALOG)
    strictEqual(read.state.x, 4321)
    strictEqual(read.state.folded, 'ground')
    strictEqual(read.lang, 'en')
  })

  /** Every section of the panel folds on its own, so each needs its own bit. */
  test('carries which sections of the panel are folded', () => {
    const folded = SECTIONS.filter((_, index) => index % 2 === 0).join(' ')
    strictEqual(back(coded(saved({ folded }))).state.folded, folded)
    strictEqual(back(coded(saved({ folded: '' }))).state.folded, '')
    strictEqual(back(coded(saved({ folded: SECTIONS.join(' ') }))).state.folded, SECTIONS.join(' '))
  })

  /**
   * A setup past what 32 bits of float reach has no code at all, because the
   * value would come back as infinity. The page says so rather than hand out a
   * link that opens on something else.
   */
  test('has no code for a setup a link cannot carry', () => {
    strictEqual(encode(saved({ x: 1e39 }), ALL), null)
    strictEqual(encode(saved({ D: Number.MIN_VALUE }), ALL), null)
  })
})

describe('reading a share code', () => {
  test('refuses every single change to one character', () => {
    const code = coded(saved({ x: 17, yaw: 200, g: 3, air: 0.4 }))
    for (let at = 0; at < code.length; at++) {
      for (const digit of DIGITS) {
        if (digit === code[at]) {
          continue
        }
        const bent = code.slice(0, at) + digit + code.slice(at + 1)
        ok(!decode(bent).ok, `a code with ${digit} at ${at} was read as a setup`)
      }
    }
  })

  test('refuses a character added, dropped, or the code cut short', () => {
    const code = coded(saved({ z: 4, pitch: -12 }))
    // The end is one of the places a character can be added, and the one a
    // link carrying a trailing character reaches.
    for (let at = 0; at <= code.length; at++) {
      ok(!decode(`${code.slice(0, at)}A${code.slice(at)}`).ok, `adding a character at ${at} was read as a setup`)
      if (at < code.length) {
        ok(!decode(code.slice(0, at) + code.slice(at + 1)).ok, `dropping the character at ${at} was read as a setup`)
      }
      if (at > 0 && at < code.length) {
        ok(!decode(code.slice(0, at)).ok, `a code cut to ${at} characters was read as a setup`)
      }
    }
  })

  test('refuses text that was never a code', () => {
    for (const text of ['', 'hello world', '#', 'A', 'AA', '....']) {
      ok(!decode(text).ok, `${text} was read as a setup`)
    }
  })

  /**
   * A fragment too short to hold a version, a group mask and a checksum was
   * never a code, whatever its first character says, so it is not reported as
   * one written by a newer page.
   */
  test('refuses a fragment too short to be a code without blaming a newer page', () => {
    for (const text of ['B', 'BA', 'b-']) {
      const read = decode(text)
      ok(!read.ok && read.why === 'broken', `${text} was read as a code from a newer page`)
    }
  })

  /**
   * Two bits hold the language and the page offers three, so a code can name a
   * fourth that does not exist. No encoder writes one, so the code here is
   * built by hand: the group mask names the language alone, its two bits are
   * set to the fourth value, and the checksum is found by trying every one
   * until the reader accepts it. What the reader does then is refuse the code
   * rather than open on a language the page does not have.
   */
  test('refuses a language it does not have, checksum and all', () => {
    let refused = 0
    let read = 0
    for (let crc = 0; crc <= 0xffff; crc++) {
      const code = `AB${digitsFor([0xc0, crc >>> 8, crc & 255])}`
      if (decode(code).ok) {
        read++
      } else {
        refused++
      }
    }
    strictEqual(read, 0, 'a code naming a language the page does not have was read as a setup')
    strictEqual(refused, 0x10000)
    // A code of that shape naming a language the page does have is read, which
    // is what makes the refusal of the forged one about the language rather
    // than about the shape of the code.
    const good = coded(saved({}, 'vi'), new Set<ShareGroup>(['lang']))
    strictEqual(back(good).lang, 'vi')
    strictEqual(good.length, 6)
  })

  /**
   * A code from a newer page is worth telling apart from text that was never a
   * code, because the reader can do something about the first and not about
   * the second.
   */
  test('tells a newer version apart from text that was never a code', () => {
    const code = coded(saved())
    const newer = decode(`B${code.slice(1)}`)
    strictEqual(newer.ok, false)
    ok(!newer.ok && newer.why === 'newer')
    const nonsense = decode('!!!!')
    ok(!nonsense.ok && nonsense.why === 'broken')
  })

  /**
   * Every field of the sandbox sits in exactly one group, so a link that
   * carries every group carries the whole setup and a link missing one group
   * loses that group's fields and no others. A field in no group would be
   * silently left behind by every link; a field in two would be written twice.
   *
   * Each value here differs from the one the page opens with, which is what
   * makes a field coming back as the opening value mean that it was not
   * carried.
   */
  test('puts every field of the sandbox in exactly one group', () => {
    const one = saved(
      {
        x: 11,
        z: 22,
        h: 33,
        yaw: 44,
        pitch: -55,
        fov: 66,
        b: 0.5,
        D: 77,
        Fy: 88,
        world: 2,
        grid: 1,
        gridInk: 2,
        full: 1,
        wind: 9,
        windFrom: 99,
        g: 3,
        air: 0.5,
        stop: 4,
        eye: 0,
        ball: 0,
        stars: 0,
        planets: 0,
        galaxies: 0,
        names: 1,
        shift: 0,
        traffic: 0,
        ships: 0,
        birds: 0,
        sea: 0,
        plants: 0,
        move: 0,
        shut: 1,
        folded: 'ground grid',
        mapZoom: 2,
        mapMin: 1,
        min: 1,
        auto: 1,
      },
      'vi',
    )
    const mine = fieldsOf(one.state)
    const start = fieldsOf(initial())
    const keys = Object.keys(mine)
    for (const key of keys) {
      ok(mine[key] !== start[key], `the test's own setup leaves ${key} as the page opens it`)
    }
    for (const key of keys) {
      // Which groups, dropped, leave this field as the page opens it, which is
      // the group that was carrying it.
      const carrying = SHARE_GROUPS.filter(group => {
        const without = new Set(SHARE_GROUPS.filter(other => other !== group))
        const read = decode(coded(one, without))
        ok(read.ok, `a code without ${group} did not read back`)
        const now = fieldsOf(read.saved.state)[key]
        const opened = start[key]
        return typeof now === 'number' && typeof opened === 'number' ? Math.abs(now - opened) < 1e-9 : now === opened
      })
      strictEqual(carrying.length, 1, `${key} is carried by ${carrying.length} groups: ${carrying.join(' ')}`)
    }
    const withoutLang = new Set(SHARE_GROUPS.filter(group => group !== 'lang'))
    strictEqual(back(coded(one, withoutLang)).lang, 'auto', 'the language is not the lang group alone')
    strictEqual(back(coded(one)).lang, 'vi')
  })
})
