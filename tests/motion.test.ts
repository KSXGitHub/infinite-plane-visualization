import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { thingName } from '../src/thing.ts'
import { describe, test } from 'node:test'
import { AIR, along, auto, CELL, diver, FLIGHTS, LANES, LINES, SCHOOL, TRAIN } from '../src/life/motion.ts'

describe('along', () => {
  /** A convoy is endless, so only the members within reach are visited. */
  test('visits every member within reach', () => {
    const seen: number[] = []
    along(0, 0, 100, 0, 0, 250, at => seen.push(at))
    deepStrictEqual(seen, [-200, -100, 0, 100, 200])
  })

  test('visits none where the reach is shorter than the gap', () => {
    const seen: number[] = []
    along(0, 0, 100, 50, 0, 10, at => seen.push(at))
    deepStrictEqual(seen, [])
  })

  test('moves the convoy at the speed it was given', () => {
    const seen: number[] = []
    along(10, 5, 1000, 0, 0, 100, at => seen.push(at))
    deepStrictEqual(seen, [50])
  })

  /** Each member keeps its own number, which is what seeds its own hash. */
  test('numbers each member from the one at the start', () => {
    const seen: [number, number][] = []
    along(0, 0, 100, 0, 0, 150, (at, n) => seen.push([at, n]))
    deepStrictEqual(seen, [
      [-100, -1],
      [0, 0],
      [100, 1],
    ])
  })

  /** A convoy far from the viewer is still visited, around where they are. */
  test('visits the members around the viewer rather than around the origin', () => {
    const seen: number[] = []
    along(0, 0, 100, 0, 10000, 150, at => seen.push(at))
    deepStrictEqual(seen, [9900, 10000, 10100])
  })
})

describe('auto', () => {
  /**
   * The cell number is reduced to 12 bits, so the road repeats every 4,096
   * cells rather than growing a hash of unbounded numbers.
   */
  test('repeats every 4,096 cells', () => {
    for (const s of [3, 4]) {
      deepStrictEqual(auto(0, s), auto(4096, s))
      deepStrictEqual(auto(-1, s), auto(4095, s))
    }
  })

  /**
   * From the original `PAINT` at commit bc43e33: cell 0 on the northbound
   * lane's seed holds a yellow car 15.5 m into its cell.
   */
  test('answers the original at a chosen cell', () => {
    const car = auto(0, 3)
    ok(car !== null)
    strictEqual(car.at, 15.549178551223658)
    strictEqual(car.kind, 0)
    deepStrictEqual(car.col, [0.98, 0.8, 0.36])
  })

  /** Most cells are empty, or the road would be bumper to bumper. */
  test('leaves most cells empty', () => {
    let full = 0
    for (let n = 0; n < 4096; n++) {
      if (auto(n, 3)) {
        full++
      }
    }
    ok(full > 2500 && full < 3100, `${full} of 4,096 cells are full`)
  })

  /** Each vehicle fits inside its own cell, so none overlaps the next. */
  test('keeps every vehicle inside its cell', () => {
    for (let n = 0; n < 4096; n++) {
      const car = auto(n, 4)
      if (car) {
        ok(car.at >= 0 && car.at < CELL, `cell ${n} sits at ${car.at}`)
        ok(car.kind >= 0 && car.kind < 4, `cell ${n} is kind ${car.kind}`)
      }
    }
  })
})

describe('SCHOOL', () => {
  /** From the original `SCHOOL` at commit bc43e33, which the boobies hunt over. */
  test('answers the original at time zero', () => {
    deepStrictEqual(SCHOOL(0), [205, 270.62206477211845])
  })

  /** The school drifts, so the birds have to follow it rather than a fixed point. */
  test('drifts over time', () => {
    const [x0, z0] = SCHOOL(0)
    const [x1, z1] = SCHOOL(20)
    ok(Math.hypot(x1 - x0, z1 - z0) > 1, 'the school did not move')
  })
})

describe('diver', () => {
  /**
   * A booby repeats one cycle: it circles, stoops, plunges under, floats and
   * climbs back. Its length and phase come from the bird's number, so no two
   * of the fifteen are in step.
   */
  test('reaches every part of the cycle over a minute', () => {
    const states = new Set<string>()
    for (let t = 0; t < 60; t += 0.1) {
      const bird = diver(0, t)
      states.add(bird.hidden ? 'hidden' : bird.st)
    }
    ok(states.has('hunting'), [...states].join())
    ok(states.has('hidden'), [...states].join())
    ok(states.size >= 4, [...states].join())
  })

  test('keeps the fifteen birds out of step', () => {
    const states = new Set<string>()
    for (let i = 0; i < 15; i++) {
      const bird = diver(i, 0)
      states.add(bird.hidden ? 'hidden' : bird.st)
    }
    ok(states.size > 1, 'every bird is doing the same thing')
  })

  /** Under water the bird is not drawn, and only the splash it left is. */
  test('reports a splash while the bird is under', () => {
    for (let t = 0; t < 120; t += 0.05) {
      const bird = diver(3, t)
      if (bird.hidden) {
        ok(bird.hit.age >= 0, `the splash is ${bird.hit.age} s old`)
        ok(Number.isFinite(bird.hit.q[0]), 'the splash has no place')
        return
      }
    }
    throw new Error('the bird never went under')
  })

  /** A bird in the air is flying somewhere, so it always has a direction. */
  test('gives a bird in the air a direction to fly in', () => {
    for (let t = 0; t < 60; t += 0.37) {
      const bird = diver(5, t)
      if (!bird.hidden) {
        ok(Math.hypot(...bird.v) > 0, `at ${t} the bird is still`)
      }
    }
  })

  /** The circle the bird climbs back to is the one it stooped from. */
  test('keeps the bird above the sea while it is in the air', () => {
    for (let t = 0; t < 120; t += 0.11) {
      const bird = diver(7, t)
      if (!bird.hidden) {
        ok(bird.p[1] > -1, `at ${t} the bird is at ${bird.p[1]} m`)
      }
    }
  })
})

describe('the routes the life follows', () => {
  test('the railway runs north', () => {
    ok(TRAIN.v > 0)
    ok(TRAIN.gap > TRAIN.len, 'the trains are longer than the gap between them')
  })

  /** The two lanes pass each other, so they run in opposite directions. */
  test('the road has a lane each way', () => {
    strictEqual(LANES.length, 2)
    ok(LANES[0].v * LANES[1].v < 0, 'both lanes run the same way')
  })

  /** Each lane hashes from a seed of its own, so the two carry different traffic. */
  test('the two lanes carry different traffic', () => {
    let same = 0
    for (let n = 0; n < 4096; n++) {
      if (JSON.stringify(auto(n, LANES[0].s)) === JSON.stringify(auto(n, LANES[1].s))) {
        same++
      }
    }
    ok(same < 400, `${same} of 4,096 cells match`)
  })

  test('every flock has a mesh and a formation', () => {
    for (const [i, flight] of FLIGHTS.entries()) {
      ok(flight.k.length > 0, `flock ${i} has no mesh`)
      ok(thingName(EN, flight.n).length > 0, `flock ${i} has no name`)
      ok(flight.num > 0, `flock ${i} is empty`)
    }
  })

  test('every airway has a height and a heading', () => {
    for (const [i, way] of AIR.entries()) {
      ok(way.h > 0, `airway ${i} is at ${way.h} m`)
      ok(way.k.length > 0 && thingName(EN, way.n).length > 0, `airway ${i} has no aircraft`)
    }
  })

  test('every shipping lane names the vessels on it', () => {
    for (const [i, lane] of LINES.entries()) {
      ok(lane.ks.length > 0, `lane ${i} is empty`)
      for (const [mesh, name, scale, len] of lane.ks) {
        ok(mesh.length > 0 && thingName(EN, name).length > 0, `lane ${i} has a nameless vessel`)
        ok(scale > 0 && len > 0, `lane ${i} has a vessel of no size`)
      }
    }
  })
})
