import { ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { thingName } from '../src/thing.ts'
import { describe, test } from 'node:test'
import { type Camera, DOT, INSTANCE, Scene } from '../src/life/scene.ts'
import { initial, type Sandbox, type Setup } from '../src/state.ts'
import { ISLANDS } from '../src/islands.ts'
import { woodOn } from '../src/life/islands.ts'
import { FIXTURES } from '../src/world.ts'

/** A camera at the harbour, with the given fields changed. */
const camera = (fields: Partial<Camera> = {}): Camera =>
  Object.assign(
    {
      x: 238,
      z: 312,
      near: true,
      zoom: 1,
      base: null,
      train: 2000,
      cars: 2000,
      same: false,
      frame: 0,
      h: 9,
      reach: 0,
      cull: null,
    },
    fields,
  )

const shown = (fields: Setup = {}): Sandbox => Object.assign(initial(), fields)

/** The island with the largest wood on it, which every test of a wood uses. */
const WOODED = ISLANDS.reduce((most, one) => (woodOn(one).length > woodOn(most).length ? one : most))

/** How many instances were filled across every mesh of a list. */
const count = (list: Map<string, number[]>): number =>
  [...list.values()].reduce((sum, into) => sum + into.length / INSTANCE, 0)

/** How many floats one filled frame holds, instances and droplets together. */
const floats = (scene: Scene): number =>
  scene.dots.length + [...scene.list.values(), ...scene.soft.values()].reduce((sum, into) => sum + into.length, 0)

describe('Scene', () => {
  /**
   * Nothing is stepped from the frame before it, so the same clock has to give
   * the same scene however the viewer reached it.
   */
  test('fills the same scene for the same clock', () => {
    const first = new Scene()
    const second = new Scene()
    first.fill(42, camera(), shown())
    second.fill(42, camera(), shown())
    strictEqual(floats(second), floats(first))
    for (const [mesh, into] of first.list) {
      ok(
        second.list.get(mesh)?.every((x, i) => x === into[i]),
        `${mesh} differs`,
      )
    }
  })

  test('fills a different scene as the clock runs on', () => {
    const scene = new Scene()
    scene.fill(0, camera(), shown())
    const before = [...(scene.list.get('ferry') ?? [])]
    scene.fill(30, camera(), shown())
    const after = scene.list.get('ferry') ?? []
    ok(before.length > 0, 'no ferry was placed')
    ok(
      before.some((x, i) => x !== after[i]),
      'the ferry did not move',
    )
  })

  /**
   * Positions are stored relative to the camera, because the plane reaches far
   * enough that a world position in metres would lose its last digits.
   */
  test('stores every position relative to the camera', () => {
    const near = new Scene()
    const far = new Scene()
    near.fill(10, camera({ x: 0, z: 0 }), shown({ traffic: 1 }))
    far.fill(10, camera({ x: 0, z: 1e6 }), shown({ traffic: 1 }))
    const first = near.list.get('loco')
    ok(first !== undefined && first.length > 0, 'no train was placed')
    for (let i = 0; i < first.length; i += INSTANCE) {
      ok(Math.abs(first[i + 2]) < 2100, `a carriage sits ${first[i + 2]} m away`)
    }
    ok(far.list.has('loco'), 'the far train was not placed')
  })

  /** Each switch the panel offers leaves its own part of the scene out. */
  /**
   * A whale throws a wider ring of droplets than a diving booby does, so its
   * splash is drawn from more of them. At 11 seconds one is in the water.
   */
  test('throws more droplets from a larger splash', () => {
    const quiet = new Scene()
    quiet.fill(20, camera(), shown())
    const breach = new Scene()
    breach.fill(11, camera(), shown())
    ok(breach.dots.length > quiet.dots.length, `${breach.dots.length} against ${quiet.dots.length}`)
  })

  test('leaves out what each switch turns off', () => {
    const everything = new Scene()
    everything.fill(5, camera(), shown())
    for (const off of ['traffic', 'ships', 'birds', 'sea'] as const) {
      const scene = new Scene()
      scene.fill(5, camera(), shown({ [off]: 0 }))
      ok(count(scene.list) < count(everything.list), `turning ${off} off changed nothing`)
    }
  })

  /**
   * An island is land rather than life, so it is still placed from a frame too
   * wide for anything alive to show in.
   */
  test('fills nothing but the fixtures and the islands where nothing alive is near enough to see', () => {
    const scene = new Scene()
    scene.fill(5, camera({ near: false, base: FIXTURES }), shown())
    strictEqual(count(scene.list), FIXTURES.length + ISLANDS.length)
  })

  /** An island carries a wood, fallen stone and seabirds once a viewer is near it. */
  test('stands the wood and the stone of an island the viewer is near on it', () => {
    const isle = WOODED
    const scene = new Scene()
    scene.fill(5, camera({ x: isle.x, z: isle.z, base: null }), shown())
    ok(isle.wood !== null)
    strictEqual(scene.list.get(isle.wood)?.length ?? 0, INSTANCE * woodOn(isle).length)
    ok((scene.list.get('boulder')?.length ?? 0) > 0, 'no stone was left on it')
    ok((scene.list.get('seal')?.length ?? 0) > 0, 'no seal hauled out on it')
  })

  /** A tree or a block near enough to make out is a tree or a block to name. */
  test('names what stands on an island the crosshair could reach', () => {
    const isle = WOODED
    const scene = new Scene()
    scene.fill(5, camera({ x: isle.x, z: isle.z, base: null }), shown())
    const named = new Set(scene.items.map(([thing]) => thingName(EN, thing)))
    ok(isle.wood !== null)
    ok(named.has(EN.name[isle.wood]), `no ${isle.wood} was named`)
    ok(named.has(EN.name.boulder), 'no fallen block was named')
  })

  /** A colony is close enough to make out only from the rock it nests on. */
  test('names a nesting bird of a stack the viewer is standing at', () => {
    const stack = ISLANDS.reduce((least, one) => (one.r < least.r ? one : least))
    const scene = new Scene()
    scene.fill(5, camera({ x: stack.x, z: stack.z, base: null }), shown())
    const named = new Set(scene.items.map(([thing]) => thingName(EN, thing)))
    ok(named.has(EN.readout.doing(EN.name.gull, EN.state.nesting)), 'no bird was reported nesting')
  })

  /**
   * What stands on an island reaches a fraction of the way the island itself
   * does, since a wood a few kilometres out is already there in the green the
   * island's own surface is painted. The nearer half of a wood is still inside
   * that reach from just outside it, so it thins out rather than going at once.
   */
  test('thins out what stands on an island as it runs out of reach', () => {
    const wood = WOODED.wood
    ok(wood !== null)
    const trees = (east: number): number => {
      const scene = new Scene()
      scene.fill(5, camera({ x: WOODED.x + east, z: WOODED.z, base: null }), shown())
      return (scene.list.get(wood)?.length ?? 0) / INSTANCE
    }
    const near = trees(0)
    const far = trees(3700)
    ok(far > 0 && far < near / 2, `${far} trees of ${near} were left at 3,700 m`)
  })

  test('leaves out everything on an island too far off for any of it to show', () => {
    const wood = WOODED.wood
    ok(wood !== null)
    const scene = new Scene()
    scene.fill(5, camera({ x: WOODED.x + 9000, z: WOODED.z, base: null }), shown())
    strictEqual(scene.list.get(wood), undefined)
    strictEqual(scene.list.get('boulder'), undefined)
    strictEqual(scene.list.get('seal'), undefined)
  })

  test('places the fixtures it was given', () => {
    const scene = new Scene()
    scene.fill(5, camera({ x: 0, z: 0, near: false, base: FIXTURES }), shown())
    const people = scene.list.get('person')
    ok(people !== undefined)
    strictEqual(people.length / INSTANCE, FIXTURES.filter(f => f.mesh === 'person').length)
  })

  test('fills every instance to the width the buffer reads', () => {
    const scene = new Scene()
    scene.fill(5, camera(), shown())
    for (const [mesh, into] of scene.list) {
      strictEqual(into.length % INSTANCE, 0, `${mesh} holds a part instance`)
    }
    for (const [mesh, into] of scene.soft) {
      strictEqual(into.length % INSTANCE, 0, `${mesh} holds a part instance`)
    }
    strictEqual(scene.dots.length % DOT, 0)
  })

  /** The crosshair reports what the scene named, from where the camera is. */
  test('names things for the crosshair to report', () => {
    const scene = new Scene()
    scene.fill(5, camera(), shown())
    ok(scene.items.length > 0, 'nothing was named')
    for (const [thing, , , , r] of scene.items) {
      const name = thingName(EN, thing)
      ok(name.length > 0, 'something was named with nothing')
      ok(r > 0, `${name} has a radius of ${r}`)
    }
  })

  /**
   * A train is long, so the whole of it answers to the crosshair rather than
   * only its middle.
   */
  test('names the whole length of a train', () => {
    const scene = new Scene()
    scene.fill(0, camera({ x: -6, z: 0 }), shown({ traffic: 1 }))
    const trains = scene.items.filter(([thing]) => thingName(EN, thing) === EN.name.train)
    ok(trains.length > 1, `the train answers at ${trains.length} places`)
  })

  /** Each road cell holds at most one vehicle, and each is named for what it is. */
  test('names a road vehicle for what it is', () => {
    const scene = new Scene()
    scene.fill(0, camera({ x: 40, z: 0 }), shown({ traffic: 1 }))
    const names = new Set(scene.items.map(([thing]) => thingName(EN, thing)))
    ok(
      [EN.name.car, EN.name.truck, EN.name.bus].some(name => names.has(name)),
      [...names].join(),
    )
  })

  /** A new fill clears the frame before it rather than adding to it. */
  test('clears the frame before filling the next', () => {
    const scene = new Scene()
    scene.fill(5, camera(), shown())
    const first = floats(scene)
    scene.fill(5, camera(), shown())
    strictEqual(floats(scene), first)
  })
})
