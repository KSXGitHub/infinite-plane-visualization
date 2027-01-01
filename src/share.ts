/**
 * The sandbox as a share code, which is what goes after the `#` in a link.
 *
 * A code is a record of fixed shape rather than compressed text: every field
 * sits at a known bit offset, so nothing in it names a field. The page knows
 * the layout, and the reader's half of the work is to check that what arrived
 * is a layout it knows.
 *
 * The code starts with one character for the version and one for which groups
 * of fields it carries, and what follows those is the fields themselves
 * followed by a checksum. A sharer may leave a group out, and a group left out
 * comes back as the setup the page opens with.
 *
 * The checksum at the end of a code is what catches a character changed,
 * added or dropped, and it covers the version, the group mask and every bit
 * of the body, the zeros past the last field included. Before it is reached,
 * three cheaper checks refuse a fragment outright: one holding a character no
 * code is written in was never a code, one whose first character names a
 * version this page does not know was written by a newer page, and one whose
 * length disagrees with what its group mask asks for is refused rather than
 * read past its end. What survives all four is still offered to
 * `src/store.ts`'s own field-by-field read before it becomes a sandbox.
 */

import { ZOOM_IN, ZOOM_OUT } from './minimap.ts'
import { fovAt, fovTo, GRID_INK, gridInkAt, gridInkTo } from './scales.ts'
import { isLang, LANGS } from './i18n/index.ts'
import { type Fold, FOLDS, readFolded, writeFolded } from './sections.ts'
import { initial, type Sandbox } from './state.ts'
import { STOPS } from './tour.ts'
import { type Shareable, takeSandbox } from './store.ts'
import { WIND_TOP } from './wind.ts'

/** The groups a sharer may leave out, in the order their fields are written. */
export const SHARE_GROUPS = ['view', 'world', 'life', 'overlay', 'ui', 'lang'] as const

/** One group of the fields a share code carries. */
export type ShareGroup = (typeof SHARE_GROUPS)[number]

/** Whether a value is one of the groups a link can carry. */
export const isShareGroup = (value: unknown): value is ShareGroup =>
  typeof value === 'string' && SHARE_GROUPS.some(group => group === value)

/** The groups a share code carries unless the sharer says otherwise. */
export const SHARED_BY_DEFAULT: ReadonlySet<ShareGroup> = new Set(SHARE_GROUPS.filter(group => group !== 'lang'))

/** The character a value of 0 to 63 is written as, and which no link mangles. */
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

const VALUES: ReadonlyMap<string, number> = new Map(
  Array.from({ length: DIGITS.length }, (_, value) => [DIGITS[value], value]),
)

/** The layout this page writes, and the only one it writes. */
const VERSION = 0

/** A value held to the bounds the field it belongs to is read back within. */
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

/** One field's value as the integer a code stores, and back again. */
interface Codec {
  readonly bits: number
  readonly from: (value: number) => number
  readonly to: (stored: number) => number
}

/** The four bytes a 32-bit float is read and written through. */
const WORD = new DataView(new ArrayBuffer(4))

/**
 * A number stored as the 32 bits of a float.
 *
 * This is the form for a field the page compares against a landmark exactly,
 * such as gravity against zero or a distance against one, because a float
 * carries 0, 1 and a small whole number back unchanged where a scale of its
 * own range would not. A value past what 32 bits reach comes back as infinity,
 * which `src/store.ts` refuses, and which is why a code is read back once
 * before it is offered as a link.
 */
const float: Codec = {
  bits: 32,
  from: value => {
    WORD.setFloat32(0, value)
    return WORD.getUint32(0)
  },
  to: stored => {
    WORD.setUint32(0, stored)
    return WORD.getFloat32(0)
  },
}

/** A whole number from `low` up, stored as the count of steps above it. */
const fixed = (bits: number, step: number, low: number, high: number): Codec => ({
  bits,
  from: value => Math.round((clamp(value, low, high) - low) / step),
  to: stored => clamp(low + stored * step, low, high),
})

/** A number from 0 to `high`, stored as a fraction of the room the bits give. */
const over = (bits: number, high: number): Codec => {
  const top = 2 ** bits - 1
  return {
    bits,
    from: value => Math.round((clamp(value, 0, high) / high) * top),
    to: stored => (stored / top) * high,
  }
}

/**
 * An angle, folded into one turn and stored as a fraction of it.
 *
 * A bearing given the other way round is folded to the same bearing counted
 * forwards, so that what is stored is never a negative number. Writing a
 * negative one would land on the same bits, since a field of this width keeps
 * only the low ones and those are the fold, but nothing here may depend on
 * that: what is handed to the cursor is the value the cursor is told the width
 * of.
 */
const turn = (bits: number): Codec => {
  const round = 2 ** bits
  return {
    bits,
    from: value => Math.round((((value % 360) + 360) % 360) * (round / 360)) % round,
    to: stored => stored * (360 / round),
  }
}

/**
 * A number stored as where its own slider stands, which is what keeps the
 * marks on that slider landing where they did.
 *
 * The scale is read back clamped to the field's own bounds, because a slider
 * at one end can answer a hair outside them, which `src/store.ts` refuses.
 */
const along = (
  bits: number,
  to: (value: number) => number,
  at: (position: number) => number,
  low: number,
  high: number,
): Codec => {
  const top = 2 ** bits - 1
  return {
    bits,
    from: value => Math.round(clamp(to(value), 0, 1) * top),
    to: stored => clamp(at(stored / top), low, high),
  }
}

/** A switch, stored as the number the shaders are given. */
const flag: Codec = { bits: 1, from: value => value, to: stored => stored }

/** What a code is read into before `src/store.ts` reads it field by field. */
interface Draft {
  readonly state: Record<string, unknown>
  lang: string
}

/** One field of a group, which knows its own width and nothing of its neighbours. */
interface Entry {
  readonly bits: number
  readonly of: (saved: Shareable) => number
  readonly into: (stored: number, draft: Draft) => boolean
}

/** Every number the sandbox holds, which is every field but two. */
type NumberKey = { [K in keyof Sandbox]: Sandbox[K] extends number ? K : never }[keyof Sandbox]

/**
 * A slot a field of the sandbox once filled.
 *
 * A code writes each field at its own place in order, so a field that goes
 * takes every field after it one place along and every link already shared
 * reads back as a different setup. The slot stays instead: it is written as
 * zero and what it holds is read and forgotten.
 */
const retired = (bits: number): Entry => ({
  bits,
  of: () => 0,
  into: () => true,
})

const field = (key: NumberKey, codec: Codec): Entry => ({
  bits: codec.bits,
  of: saved => codec.from(saved.state[key]),
  into: (stored, draft) => {
    draft.state[key] = codec.to(stored)
    return true
  },
})

/**
 * Which sections of the controls panel are folded, as one bit each in the
 * order `src/sections.ts` lists the names a fold list may hold.
 *
 * The sandbox holds them as the text that module writes, which names each
 * folded section in that same order, so a set of bits comes back as the one
 * text that stands for it.
 */
const FOLDED: Entry = {
  bits: FOLDS.length,
  of: saved => {
    const folded = readFolded(saved.state.folded) ?? new Set<Fold>()
    return FOLDS.reduce((bits, name, index) => bits | (folded.has(name) ? 1 << (FOLDS.length - 1 - index) : 0), 0)
  },
  into: (stored, draft) => {
    const folded = new Set(FOLDS.filter((_, index) => (stored >>> (FOLDS.length - 1 - index)) & 1))
    draft.state.folded = writeFolded(folded)
    return true
  },
}

/** The language, as where it stands in the list the page offers. */
const LANG: Entry = {
  bits: 2,
  of: saved => LANGS.indexOf(saved.lang),
  into: (stored, draft) => {
    const lang = LANGS[stored]
    if (lang === undefined) {
      return false
    }
    draft.lang = lang
    return true
  },
}

/** The fields of each group, in the order a code writes them. */
const GROUPS: Readonly<Record<ShareGroup, readonly Entry[]>> = {
  view: [
    field('x', float),
    field('z', float),
    field('h', float),
    field('yaw', turn(24)),
    field('pitch', fixed(24, 1 / 65536, -90, 90)),
    field('fov', along(16, fovTo, fovAt, 0.1, 115)),
    field('b', over(16, 1)),
    field('D', float),
    field('Fy', float),
  ],
  world: [
    field('world', fixed(2, 1, 0, 2)),
    field('grid', fixed(2, 1, 0, 3)),
    field('gridInk', along(12, gridInkTo, gridInkAt, GRID_INK[0], GRID_INK[1])),
    field('g', float),
    field('air', over(16, 1)),
    field('wind', over(16, WIND_TOP)),
    field('windFrom', fixed(9, 1, 0, 360)),
  ],
  life: [
    field('stars', flag),
    field('planets', flag),
    field('galaxies', flag),
    field('names', flag),
    field('shift', flag),
    field('traffic', flag),
    field('ships', flag),
    field('birds', flag),
    field('sea', flag),
    field('plants', flag),
    field('move', flag),
  ],
  // The second slot switched the outline of the painted square, which the
  // ground paints now. It is kept so that a link written while that switch
  // existed still reads back as the setup it was written for.
  overlay: [field('eye', flag), retired(flag.bits), field('ball', flag), field('full', flag)],
  ui: [
    field('shut', flag),
    FOLDED,
    field('mapZoom', fixed(4, 1, ZOOM_OUT, ZOOM_IN)),
    field('mapMin', flag),
    field('min', flag),
    field('stop', fixed(4, 1, 0, STOPS.length - 1)),
    field('auto', flag),
  ],
  lang: [LANG],
}

/** How many bits the given groups take, which is what sets the code's length. */
const widthOf = (groups: ReadonlySet<ShareGroup>): number =>
  SHARE_GROUPS.filter(group => groups.has(group)).reduce(
    (bits, group) => bits + GROUPS[group].reduce((sum, entry) => sum + entry.bits, 0),
    0,
  )

/**
 * A run of bits in a byte array, written and read a byte at a time.
 *
 * Each field is written whole however it straddles a byte boundary, and the
 * bits past the last field are left as the zeros the array was made with.
 */
class Bits {
  private readonly bytes: Uint8Array
  private at = 0

  constructor(bytes: Uint8Array) {
    this.bytes = bytes
  }

  put(value: number, width: number): void {
    let left = width
    while (left > 0) {
      const byte = this.at >>> 3
      const room = 8 - (this.at & 7)
      const take = Math.min(room, left)
      left -= take
      this.bytes[byte] |= ((value >>> left) & ((1 << take) - 1)) << (room - take)
      this.at += take
    }
  }

  take(width: number): number {
    let left = width
    let out = 0
    while (left > 0) {
      const byte = this.at >>> 3
      const room = 8 - (this.at & 7)
      const got = Math.min(room, left)
      left -= got
      out = out * 2 ** got + ((this.bytes[byte] >>> (room - got)) & ((1 << got) - 1))
      this.at += got
    }
    return out >>> 0
  }
}

/**
 * The checksum a code carries, which is CRC-16/CCITT-FALSE over the version,
 * the group mask and the fields.
 *
 * It is what catches a character changed for another, which the length and the
 * zero bits past the last field cannot see.
 */
const sum = (bytes: Uint8Array): number => {
  let crc = 0xffff
  for (const byte of bytes) {
    crc ^= byte << 8
    for (let step = 0; step < 8; step++) {
      crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff
    }
  }
  return crc
}

/** The bytes written as the characters a link carries. */
const written = (bytes: Uint8Array): string => {
  let out = ''
  let held = 0
  let have = 0
  for (const byte of bytes) {
    held = held * 256 + byte
    have += 8
    while (have >= 6) {
      have -= 6
      out += DIGITS[(held >>> have) & 63]
      held &= (1 << have) - 1
    }
  }
  return have > 0 ? out + DIGITS[(held << (6 - have)) & 63] : out
}

/**
 * The value of each character, or nothing where one of them is not a character
 * a code is written in.
 *
 * This is checked over the whole fragment before anything else, because a
 * fragment holding such a character was never a code whatever its first
 * character says, and an ordinary anchor on a page is the common case.
 */
const digitsOf = (code: string): number[] | null => {
  const out: number[] = []
  for (const digit of code) {
    const value = VALUES.get(digit)
    if (value === undefined) {
      return null
    }
    out.push(value)
  }
  return out
}

/**
 * The bytes a run of digits stands for, or nothing where the bits past the
 * last byte are not zero.
 */
const read = (digits: readonly number[]): Uint8Array | null => {
  let held = 0
  let have = 0
  const out: number[] = []
  for (const value of digits) {
    held = (held << 6) | value
    have += 6
    if (have >= 8) {
      have -= 8
      out.push((held >>> have) & 255)
      held &= (1 << have) - 1
    }
  }
  return held === 0 ? new Uint8Array(out) : null
}

/** The mask that says which groups a code carries. */
const maskOf = (groups: ReadonlySet<ShareGroup>): number =>
  SHARE_GROUPS.reduce(
    (mask, group, index) => mask | (groups.has(group) ? 1 << (SHARE_GROUPS.length - 1 - index) : 0),
    0,
  )

/** Which groups a mask says a code carries. */
const groupsOf = (mask: number): Set<ShareGroup> =>
  new Set(SHARE_GROUPS.filter((_, index) => (mask >>> (SHARE_GROUPS.length - 1 - index)) & 1))

/** The code a sandbox makes, carrying the given groups and nothing else. */
const coded = (saved: Shareable, groups: ReadonlySet<ShareGroup>): string => {
  const body = new Uint8Array(Math.ceil(widthOf(groups) / 8))
  const bits = new Bits(body)
  for (const group of SHARE_GROUPS) {
    if (groups.has(group)) {
      for (const entry of GROUPS[group]) {
        bits.put(entry.of(saved), entry.bits)
      }
    }
  }
  const mask = maskOf(groups)
  const crc = sum(Uint8Array.from([VERSION, mask, ...body]))
  return DIGITS[VERSION] + DIGITS[mask] + written(Uint8Array.from([...body, crc >>> 8, crc & 255]))
}

/** What a share code was read as. */
export type Read =
  | { readonly ok: true; readonly saved: Shareable; readonly groups: ReadonlySet<ShareGroup> }
  | { readonly ok: false; readonly why: 'newer' | 'broken' }

/**
 * The setup a share code describes, or why it describes none.
 *
 * A code whose first character is one of the sixty-four and names a version
 * this page does not know was written by a newer page, which is worth saying
 * apart from text that was never a code.
 */
export const decode = (code: string): Read => {
  const digits = digitsOf(code)
  if (digits === null || digits.length < 3) {
    return { ok: false, why: 'broken' }
  }
  const [version, mask] = digits
  if (version !== VERSION) {
    return { ok: false, why: 'newer' }
  }
  const groups = groupsOf(mask)
  const bytes = read(digits.slice(2))
  const body = Math.ceil(widthOf(groups) / 8)
  if (bytes === null || bytes.length !== body + 2) {
    return { ok: false, why: 'broken' }
  }
  const crc = (bytes[body] << 8) | bytes[body + 1]
  if (sum(Uint8Array.from([version, mask, ...bytes.subarray(0, body)])) !== crc) {
    return { ok: false, why: 'broken' }
  }
  const draft: Draft = { state: { ...initial() }, lang: 'auto' }
  const bits = new Bits(bytes.subarray(0, body))
  for (const group of SHARE_GROUPS) {
    if (groups.has(group)) {
      for (const entry of GROUPS[group]) {
        if (!entry.into(bits.take(entry.bits), draft)) {
          return { ok: false, why: 'broken' }
        }
      }
    }
  }
  const state = takeSandbox(draft.state)
  if (state === null || !isLang(draft.lang)) {
    return { ok: false, why: 'broken' }
  }
  return { ok: true, saved: { state, lang: draft.lang }, groups }
}

/**
 * The code for a sandbox, or nothing where it has no code.
 *
 * The code is read back before it is handed out, because a field past what 32
 * bits of float reach comes back as infinity, which is not a sandbox. A setup
 * that far out is one the page says cannot be shared rather than one it offers
 * a link to that opens on something else.
 */
export const encode = (saved: Shareable, groups: ReadonlySet<ShareGroup>): string | null => {
  const code = coded(saved, groups)
  const back = decode(code)
  return back.ok && coded(back.saved, groups) === code ? code : null
}
