/**
 * Where the animals that stay in one stretch of the plane are, and what each
 * is doing at a given moment.
 *
 * Nothing here draws: each function answers with where a creature stands, how
 * it is turned and what it is doing, so that what it does can be checked
 * without a graphics context. `src/life/scene.ts` turns the answers into
 * instances.
 *
 * Nothing is stepped from the frame before it either. A creature's whole life
 * is a function of the clock and of a number hashed from which one it is, so
 * the same moment always gives the same scene however the viewer arrived at
 * it, and a viewer who walks away and comes back finds the herd where it would
 * have got to rather than where it was left.
 */

import { hash2 } from '../hash.ts'
import { besideTheWood, forest, meadow } from '../terrain.ts'
import { plantAt, WOOD_TREES } from './flora.ts'

/** Where one creature is, how it is turned, and which mesh shows it. */
export interface Placed {
  readonly mesh: string
  readonly x: number
  readonly z: number
  /** How high off the ground it is, which is 0 for anything walking on it. */
  readonly y: number
  /** Which way it faces, in radians clockwise from north. */
  readonly yaw: number
  /** How large it is drawn, as a multiple of the mesh's own size. */
  readonly size: number
  /** What the crosshair says it is doing, where that is worth saying. */
  readonly doing: 'resting' | 'grazing' | 'perching' | null
}

/** The sand between the green land and the water, in metres east. */
export const WET_SAND: readonly [number, number] = [71, 79]

/** The strand where the palms grow, which is where the coconut crabs are. */
export const PALM_STRAND: readonly [number, number] = [50, 69]

/** How far either side of the dock nothing on the shore is placed, in metres north. */
const DOCK_CLEAR = 40

/** Whether a point on the shore is far enough from the dock to be sand at all. */
const openSand = (z: number): boolean => Math.abs(z - 142) > DOCK_CLEAR

/**
 * A number from 0 to 1 for one creature of one kind, which stands in for
 * everything about it that does not change: its size, which way it walks, how
 * far through its own cycle it is.
 *
 * `which` tells the creatures of one kind apart and `what` the kinds, so that
 * the crab numbered 3 and the deer numbered 3 are unalike.
 */
export const trait = (which: number, what: number): number => hash2(which + 9001, what * 131 + 17)

/**
 * A creature that wanders inside a patch and turns to face the way it is
 * going, given how far through its wander it is.
 *
 * The path is two circles of different periods added together, so it never
 * repeats inside the time anybody watches and never leaves the patch. The
 * heading is the direction of travel rather than a separate number, so a
 * creature always faces the way it moves.
 */
export const wander = (
  at: number,
  reach: number,
  slow: number,
  fast: number,
): { readonly dx: number; readonly dz: number; readonly yaw: number } => {
  const dx = reach * (Math.cos(at * slow) + 0.45 * Math.cos(at * fast + 1.7))
  const dz = reach * (Math.sin(at * slow) + 0.45 * Math.sin(at * fast * 1.3))
  const vx = -reach * (slow * Math.sin(at * slow) + 0.45 * fast * Math.sin(at * fast + 1.7))
  const vz = reach * (slow * Math.cos(at * slow) + 0.45 * fast * 1.3 * Math.cos(at * fast * 1.3))
  return { dx, dz, yaw: Math.atan2(vx, vz) }
}

/**
 * The crabs on the wet sand, and the hermit crabs a little higher up it.
 *
 * A shore crab walks sideways, so it is turned a quarter turn from the way it
 * goes. A hermit crab carries a shell and walks forwards, more slowly, and
 * stops more often.
 */
export const shoreCrabs = (clock: number, z0: number, reach: number): readonly Placed[] => {
  const out: Placed[] = []
  const first = Math.floor((z0 - reach) / 9)
  const last = Math.ceil((z0 + reach) / 9)
  for (let cell = first; cell <= last; cell++) {
    for (const [kind, mesh, band, speed, sideways] of [
      [0, 'crab', WET_SAND, 0.42, true],
      [1, 'hermitCrab', [PALM_STRAND[1], WET_SAND[1] - 2] as const, 0.14, false],
    ] as const) {
      const here = trait(cell, kind)
      if (here > (kind === 0 ? 0.62 : 0.4)) {
        continue
      }
      const spread = trait(cell, kind + 7)
      const home = cell * 9 + spread * 9
      if (!openSand(home)) {
        continue
      }
      const across = band[0] + (band[1] - band[0]) * trait(cell, kind + 13)
      // A crab scuttles, stops, and scuttles again, so it moves for part of
      // each turn of its cycle and stands still for the rest of it.
      const cycle = clock * speed + here * 31
      const moving = Math.sin(cycle) > -0.35 ? 1 : 0
      const walk = wander(cycle * moving + here * 17, kind === 0 ? 1.1 : 0.45, 1, 2.3)
      out.push({
        mesh,
        x: across + walk.dx,
        z: home + walk.dz,
        y: 0,
        yaw: walk.yaw + (sideways ? Math.PI / 2 : 0),
        size: 0.8 + 0.5 * trait(cell, kind + 21),
        doing: moving ? null : 'resting',
      })
    }
  }
  return out
}

/**
 * The coconut crabs among the palms.
 *
 * `Birgus latro` is a land hermit crab that outgrew shells, and it lives in
 * coastal woodland within a few kilometres of the sea, which is what the palm
 * strand is. It shelters in a burrow through the day and forages at night,
 * and the Sun of this plane never sets, so only the few that are out by day
 * are ever placed and each keeps near the foot of a palm.
 */
export const coconutCrabs = (clock: number, z0: number, reach: number): readonly Placed[] => {
  const out: Placed[] = []
  const first = Math.floor((z0 - reach) / 95)
  const last = Math.ceil((z0 + reach) / 95)
  for (let cell = first; cell <= last; cell++) {
    const here = trait(cell, 3)
    if (here > 0.2) {
      continue
    }
    const home = cell * 95 + trait(cell, 4) * 95
    if (!openSand(home)) {
      continue
    }
    const against = PALM_STRAND[0] + (PALM_STRAND[1] - PALM_STRAND[0]) * trait(cell, 5)
    // It moves slowly and stops for long stretches, as something that walks
    // with its skeleton outside does.
    const cycle = clock * 0.06 + here * 23
    const moving = Math.sin(cycle) > 0.3 ? 1 : 0
    const walk = wander(cycle * moving + here * 9, 2.4, 1, 1.9)
    out.push({
      mesh: 'coconutCrab',
      x: against + walk.dx,
      z: home + walk.dz,
      y: 0,
      yaw: walk.yaw,
      size: 0.75 + 0.45 * trait(cell, 6),
      doing: moving ? null : 'resting',
    })
  }
  return out
}

/** How long one deer spends grazing before it lies down, in seconds. */
const GRAZE = 210

/** How long it then rests, which is about half as long again as it grazes. */
const REST = 300

/**
 * A herd of deer on the open grass beside the wood.
 *
 * Deer are put inland of the tree line rather than on the shore: salt spray
 * kills what they eat, so there is nothing for a grazing animal on a beach.
 * A herd is one patch of grass with animals scattered over it, each chewing
 * its own way across it, and at any moment some of them are lying down.
 *
 * A stag stands with its head up while the rest have theirs down, which is
 * what a deer herd does.
 */
export const herd = (clock: number, x0: number, z0: number, reach: number): readonly Placed[] => {
  const out: Placed[] = []
  const side = 420
  for (let cellX = Math.floor((x0 - reach) / side); cellX <= Math.ceil((x0 + reach) / side); cellX++) {
    for (let cellZ = Math.floor((z0 - reach) / side); cellZ <= Math.ceil((z0 + reach) / side); cellZ++) {
      const which = cellX * 7919 + cellZ
      if (trait(which, 8) > 0.42) {
        continue
      }
      const middleX = (cellX + trait(which, 9)) * side
      const middleZ = (cellZ + trait(which, 10)) * side
      // A herd stands where there is grass to eat and the trees are behind it
      // rather than over it.
      if (meadow(middleX, middleZ) < 0.5 || forest(middleX, middleZ) > -40) {
        continue
      }
      const many = 5 + Math.floor(trait(which, 11) * 9)
      for (let one = 0; one < many; one++) {
        const mine = trait(which * 37 + one, 12)
        const spread = 26 + 34 * trait(which, 13)
        // Each animal runs its own round of grazing and resting, started at
        // its own point in it, so the herd is never all up or all down.
        const round = (clock * (0.6 + 0.3 * mine) + mine * (GRAZE + REST)) % (GRAZE + REST)
        const resting = round > GRAZE
        // The stag of a herd is the one animal that keeps its head up.
        const stag = one === 0 && trait(which, 16) < 0.7
        const walk = wander(clock * 0.012 + mine * 19, 7, 1, 2.1)
        const atX = middleX + (trait(which * 37 + one, 14) - 0.5) * 2 * spread + (resting ? 0 : walk.dx)
        const atZ = middleZ + (trait(which * 37 + one, 15) - 0.5) * 2 * spread + (resting ? 0 : walk.dz)
        // The grass is read where the animal has got to rather than where it
        // started, since a deer that has chewed its way off the grass is a
        // deer standing on bare ground.
        if (meadow(atX, atZ) < 0.3) {
          continue
        }
        out.push({
          mesh: resting ? 'deerResting' : stag ? 'stag' : 'deer',
          x: atX,
          z: atZ,
          y: 0,
          yaw: resting ? mine * 6.283 : walk.yaw,
          size: (stag ? 1.12 : 0.88 + 0.22 * mine) * 1,
          doing: resting ? 'resting' : 'grazing',
        })
      }
    }
  }
  return out
}

/** How much of the tree-line grass a stand needs before elephants use it. */
const TREE_LINE_ENOUGH = 0.6

/** How much grass an elephant needs under it to be placed there at all. */
const ELEPHANT_GRASS = 0.3

/** How far a calf's middle keeps from its mother's, in metres. */
export const AT_HER_FLANK = 2.4

/**
 * Whether a point is the open grass at the tree line that elephants feed on.
 *
 * It is out from under the canopy, near enough to the trees to be the grass
 * that runs up to them, and green enough to be worth eating. Every elephant is
 * read against this where it has got to and not only where its family set out
 * from, since one that has fed its way into the wood or onto bare ground is
 * one standing where nothing put it.
 */
export const atTheTreeLine = (x: number, z: number): boolean => {
  const intoTheWood = forest(x, z)
  return intoTheWood < 0 && besideTheWood(intoTheWood) >= TREE_LINE_ENOUGH && meadow(x, z) >= ELEPHANT_GRASS
}

/**
 * The elephant families on the grass at the tree line, and the bulls that keep
 * their own company.
 *
 * An Asian elephant feeds where forest meets grassland and walks between the
 * two, so a family is put on the open grass that runs up to the trees rather
 * than out on the plain where the deer are or in under the canopy. Which grass
 * that is comes from `besideTheWood`, which `src/terrain.ts` and
 * `src/shaders/common.glsl` both hold, so a family stands on grass the ground
 * is painted with rather than on a second guess at where it grows.
 *
 * A family travels as one: the whole of it is carried along a single slow walk
 * and each cow keeps her own place in it. A deer herd is the other way about,
 * each animal chewing its own way across the grass. The matriarch leads, and
 * behind her the cows that have calves carry them at their flank. A calf is
 * placed from its mother rather than from the family, so it is beside her
 * wherever she has got to.
 *
 * A bull is placed where no family stands, because a male leaves the family he
 * was born into and travels alone afterwards.
 *
 * None of them is resting. An elephant feeds for some sixteen hours of a day
 * and sleeps through the dark, and the Sun of this plane never sets, so the
 * hours a viewer arrives in are feeding hours.
 */
export const elephants = (clock: number, x0: number, z0: number, reach: number): readonly Placed[] => {
  const out: Placed[] = []
  // How large a cell one family or one bull stands in is, in metres.
  const side = 220
  for (let cellX = Math.floor((x0 - reach) / side); cellX <= Math.ceil((x0 + reach) / side); cellX++) {
    for (let cellZ = Math.floor((z0 - reach) / side); cellZ <= Math.ceil((z0 + reach) / side); cellZ++) {
      const which = cellX * 7919 + cellZ
      // One number settles what a cell holds: a family, a bull, or nothing.
      const pick = trait(which, 26)
      if (pick > 0.85) {
        continue
      }
      const standX = (cellX + trait(which, 27)) * side
      const standZ = (cellZ + trait(which, 28)) * side
      if (!atTheTreeLine(standX, standZ)) {
        continue
      }
      if (pick > 0.45) {
        // A bull covers more ground in a day than a family does.
        const mine = trait(which, 29)
        const roam = wander(clock * 0.008 + mine * 7, 58, 1, 1.5)
        const atX = standX + roam.dx
        const atZ = standZ + roam.dz
        if (atTheTreeLine(atX, atZ)) {
          out.push({ mesh: 'elephantBull', x: atX, z: atZ, y: 0, yaw: roam.yaw, size: 1 + 0.09 * mine, doing: null })
        }
        continue
      }
      const cows = 2 + Math.floor(trait(which, 30) * 4)
      // A family always holds a calf, and never more of them than it holds
      // cows behind the matriarch to have borne one.
      const calves = 1 + Math.floor(trait(which, 31) * (cows - 1))
      const spread = 13 + 14 * trait(which, 32)
      const walk = wander(clock * 0.004 + trait(which, 33) * 13, 30, 1, 1.7)
      for (let one = 0; one < cows; one++) {
        const mine = trait(which * 37 + one, 34)
        // Her own place in the family, and the shifting about she does in it.
        // Each place is a share of a turn rather than a pair of offsets taken
        // at random, because two animals this wide put in one spot read as a
        // single animal of a shape nothing has. The share the matriarch takes
        // is the way the family is walking, which puts her at the front.
        const round = walk.yaw + (one / cows) * 6.283
        const howFar = spread * (0.45 + 0.55 * trait(which * 37 + one, 35))
        const shift = wander(clock * 0.02 + mine * 23, 2.6, 1, 2.2)
        const atX = standX + walk.dx + shift.dx + howFar * Math.sin(round)
        const atZ = standZ + walk.dz + shift.dz + howFar * Math.cos(round)
        if (!atTheTreeLine(atX, atZ)) {
          continue
        }
        out.push({
          mesh: 'elephant',
          x: atX,
          z: atZ,
          y: 0,
          yaw: walk.yaw,
          // The matriarch is the oldest of them and so the largest.
          size: one === 0 ? 1.07 : 0.9 + 0.12 * mine,
          doing: 'grazing',
        })
        if (one === 0 || one > calves) {
          continue
        }
        // A little over a quarter turn from her heading puts her calf at her
        // flank and a shade behind it, on whichever side is his.
        const bearing = walk.yaw + (trait(which * 37 + one, 36) < 0.5 ? -1.95 : 1.95)
        const calfX = atX + AT_HER_FLANK * Math.sin(bearing)
        const calfZ = atZ + AT_HER_FLANK * Math.cos(bearing)
        if (!atTheTreeLine(calfX, calfZ)) {
          continue
        }
        out.push({
          mesh: 'elephantCalf',
          x: calfX,
          z: calfZ,
          y: 0,
          yaw: walk.yaw + 0.5 * (trait(which * 37 + one, 37) - 0.5),
          size: 0.85 + 0.55 * trait(which * 37 + one, 38),
          doing: 'grazing',
        })
      }
    }
  }
  return out
}

/** Where a tree stands that a bird can perch in, and how high its crown is. */
export interface Perch {
  readonly x: number
  readonly z: number
  /** How high off the ground a bird in it sits, in metres. */
  readonly y: number
}

/**
 * How high a tree of size 1 carries the top of its crown, in metres.
 *
 * The broadleaf's highest leaves reach 10.7 m, so a bird a little above that
 * sits on the crown rather than inside the leaves, where nothing would see it.
 */
const CROWN = 11.1

/** How far the crown's top leans from the trunk, in metres at size 1. */
const CROWN_LEAN = -0.4

/**
 * The tree of one cell of the wood, or nothing where that cell holds none.
 *
 * The tree comes from the same placement the wood is drawn from, so a bird
 * perches in a tree a viewer can see rather than in the air beside one.
 */
export const perchIn = (cellX: number, cellZ: number): Perch | null => {
  const tree = plantAt(WOOD_TREES, cellX, cellZ)
  // A bird sits on the crown rather than on the trunk, and the crown leans,
  // so the perch leans with it. Both measurements are in the tree's own size.
  return tree && { x: tree.x + tree.size * CROWN_LEAN, z: tree.z, y: tree.size * CROWN }
}

/** How long a bird that is only visiting stays in a tree, in seconds. */
const VISIT = 26

/** How long it is away again before it comes back, which is longer than it stays. */
const AWAY = 74

/**
 * The birds in the trees: the ones that stay and the ones that are passing.
 *
 * A bird that stays sits in its crown and shifts about on the branch. A bird
 * that is passing runs a round of arriving, sitting a while and leaving: it is
 * drawn flying while it is off the branch, so it is seen to come and to go
 * rather than appearing and vanishing.
 *
 * `reach` is how far from the viewer a bird is worth placing at all.
 */
export const perchers = (clock: number, x0: number, z0: number, reach: number): readonly Placed[] => {
  const out: Placed[] = []
  const cell = WOOD_TREES.cell
  const step = 4
  const firstX = Math.floor((x0 - reach) / cell / step) * step
  const lastX = Math.ceil((x0 + reach) / cell / step) * step
  const firstZ = Math.floor((z0 - reach) / cell / step) * step
  const lastZ = Math.ceil((z0 + reach) / cell / step) * step
  for (let cellX = firstX; cellX <= lastX; cellX += step) {
    for (let cellZ = firstZ; cellZ <= lastZ; cellZ += step) {
      const which = cellX * 7919 + cellZ
      const mine = trait(which, 17)
      if (mine > 0.5) {
        continue
      }
      const tree = perchIn(cellX, cellZ)
      if (!tree || Math.hypot(tree.x - x0, tree.z - z0) > reach) {
        continue
      }
      const staying = mine < 0.3
      const mesh = trait(which, 18) < 0.5 ? 'sparrow' : 'starling'
      if (staying) {
        // A bird that stays shifts along the branch and turns about on it.
        const shift = Math.sin(clock * 0.25 + mine * 29)
        out.push({
          mesh,
          x: tree.x + 0.5 * shift,
          z: tree.z + 0.3 * Math.cos(clock * 0.19 + mine * 13),
          y: tree.y + 0.12 * Math.sin(clock * 0.6 + mine * 7),
          yaw: mine * 6.283 + 0.5 * shift,
          size: 1,
          doing: 'perching',
        })
        continue
      }
      // A visiting bird: away, arriving, sitting, leaving, and away again.
      const round = (clock * 0.5 + mine * (VISIT + AWAY)) % (VISIT + AWAY)
      if (round > VISIT) {
        continue
      }
      const arriving = Math.min(1, round / 5)
      const leaving = Math.min(1, (VISIT - round) / 5)
      const off = 1 - arriving + (1 - leaving)
      const from = mine * 6.283
      out.push({
        mesh,
        x: tree.x + off * 9 * Math.sin(from),
        z: tree.z + off * 9 * Math.cos(from),
        y: tree.y + off * 5,
        yaw: from + Math.PI,
        size: 1,
        doing: off > 0.05 ? null : 'perching',
      })
    }
  }
  return out
}

/** How long a bird is out of the wood before it turns for home, in seconds. */
const FORAGE = 52

/** How long it then stays in the wood before it comes out again. */
const INSIDE = 38

/**
 * The birds that leave the wood, fly a round and come back to it.
 *
 * Each has a tree it leaves from and a place out over the open grass it goes
 * to. It flies out, circles there, flies back, and is gone into the canopy
 * for a while before it sets off again. Nothing is drawn while it is inside
 * the wood, which is where a bird in a wood is.
 */
export const foragers = (clock: number, x0: number, z0: number, reach: number): readonly Placed[] => {
  const out: Placed[] = []
  const side = 260
  for (let cellX = Math.floor((x0 - reach) / side); cellX <= Math.ceil((x0 + reach) / side); cellX++) {
    for (let cellZ = Math.floor((z0 - reach) / side); cellZ <= Math.ceil((z0 + reach) / side); cellZ++) {
      const which = cellX * 7919 + cellZ
      if (trait(which, 19) > 0.55) {
        continue
      }
      const homeX = (cellX + trait(which, 20)) * side
      const homeZ = (cellZ + trait(which, 21)) * side
      // It sets out from inside the wood and feeds over the open ground, so
      // the cell is only a home where it holds both.
      if (forest(homeX, homeZ) < 20) {
        continue
      }
      const many = 2 + Math.floor(trait(which, 22) * 4)
      for (let one = 0; one < many; one++) {
        const mine = trait(which * 37 + one, 23)
        const round = (clock * (0.85 + 0.3 * mine) + mine * (FORAGE + INSIDE)) % (FORAGE + INSIDE)
        if (round > FORAGE) {
          continue
        }
        // Out for the first part of the round, circling for the middle of it,
        // and back for the last.
        const outward = 0.22
        const went = round / FORAGE
        const reachOut = 150 + 90 * mine
        const away = trait(which * 37 + one, 24) * 6.283
        const toX = homeX + reachOut * Math.sin(away)
        const toZ = homeZ + reachOut * Math.cos(away)
        // Where it is at a given point of the round, which is asked for twice
        // so that the heading is the way it is actually going.
        const at = (part: number): readonly [number, number, number] => {
          const along = part < outward ? part / outward : part > 1 - outward ? (1 - part) / outward : 1
          const circle = part < outward || part > 1 - outward ? 0 : (part - outward) / (1 - 2 * outward)
          const turn = circle * 6.283 * 1.5
          return [
            homeX + (toX - homeX) * along + circle * 22 * Math.sin(turn),
            homeZ + (toZ - homeZ) * along + circle * 22 * Math.cos(turn),
            along,
          ]
        }
        const [atX, atZ, along] = at(went)
        const [wasX, wasZ] = at(Math.max(0, went - 0.004))
        out.push({
          mesh: trait(which * 37 + one, 25) < 0.5 ? 'starling' : 'sparrow',
          x: atX,
          z: atZ,
          y: 7 + 12 * Math.sin(Math.PI * along) + 2 * Math.sin(clock * 0.8 + mine * 11),
          // A bird faces the way it flies. At the very start of the round the
          // two points are the same, so it faces the way it is about to go.
          yaw: atX === wasX && atZ === wasZ ? Math.atan2(toX - homeX, toZ - homeZ) : Math.atan2(atX - wasX, atZ - wasZ),
          size: 1,
          doing: null,
        })
      }
    }
  }
  return out
}
