import { ok, strictEqual } from 'node:assert/strict'
import { EN } from '../src/i18n/en.ts'
import { thingName } from '../src/thing.ts'
import { describe, test } from 'node:test'
import { chunk, PLANT_INSTANCE, Planter } from '../src/life/flora.ts'
import type { Camera } from '../src/life/scene.ts'

/** A camera standing in the meadow, with the given fields changed. */
const camera = (fields: Partial<Camera> = {}): Camera =>
  Object.assign(
    {
      x: 0,
      z: 0,
      near: true,
      zoom: 1,
      base: null,
      train: 0,
      cars: 0,
      same: false,
      frame: 0,
      h: 1.7,
      reach: 400,
      cull: null,
    },
    fields,
  )

/** How many plants were collected across every mesh. */
const total = (bins: Map<string, { count: number }>): number =>
  [...bins.values()].reduce((sum, bin) => sum + bin.count, 0)

describe('Planter', () => {
  test('collects plants around the viewer', () => {
    const flora = new Planter().collect(camera())
    ok(total(flora.bins) > 0, 'no plants were collected')
    ok(flora.bins.has('grass'), [...flora.bins.keys()].join())
  })

  /** A reach of nothing is the switch that turns the plants off. */
  test('collects none where the plants reach nothing', () => {
    const flora = new Planter().collect(camera({ reach: 0 }))
    strictEqual(total(flora.bins), 0)
    strictEqual(flora.used, 0)
  })

  /** From high enough up no plant is large enough to see, so none is drawn. */
  test('collects none from higher than the furthest plant is drawn', () => {
    const flora = new Planter().collect(camera({ h: 2e5 }))
    strictEqual(total(flora.bins), 0)
  })

  /** Standing out at sea there is nothing growing to collect. */
  test('collects none out at sea', () => {
    const flora = new Planter().collect(camera({ x: 6000, z: 0 }))
    strictEqual(total(flora.bins), 0)
  })

  /** The buffer holds each mesh's plants in one run, which is what a bin says. */
  test('gives each mesh one run of the buffer', () => {
    const flora = new Planter().collect(camera())
    let next = 0
    for (const [mesh, bin] of flora.bins) {
      strictEqual(bin.offset, next * 4, `${mesh} does not follow the run before it`)
      next += bin.count * PLANT_INSTANCE
      ok(bin.count > 0, `${mesh} has an empty bin`)
    }
    strictEqual(flora.used, next)
  })

  /**
   * A bin filled once and empty now is left out of the buffer, so walking out
   * to sea hands back no runs rather than runs of nothing.
   */
  test('leaves out a mesh that has nothing left to draw', () => {
    const planter = new Planter()
    ok(total(planter.collect(camera({ x: -200, z: 100 })).bins) > 0, 'nothing grew in the meadow')
    const sea = planter.collect(camera({ x: 6000, z: 0 }))
    strictEqual(sea.bins.size, 0)
    strictEqual(sea.used, 0)
  })

  /** Only the plants worth naming are reported, and only from near enough. */
  test('reports the plants near enough for the crosshair to name', () => {
    const flora = new Planter().collect(camera({ x: -540, z: 640 }))
    ok(flora.named.length > 0, 'nothing was named in the wood')
    for (const [thing, dx, , dz] of flora.named) {
      const name = thingName(EN, thing)
      ok(name.length > 0, 'a plant was named with nothing')
      ok(Math.hypot(dx, dz) < 160, `${name} was named from ${Math.hypot(dx, dz)} m`)
    }
  })

  /**
   * Each kind of plant reaches only so far, and a viewer higher than that
   * reach is past every plant of that kind, so the grass goes first and the
   * trees last.
   */
  test('stops planting a kind once the viewer is higher than its reach', () => {
    const low = new Planter().collect(camera({ h: 1.7 }))
    const mid = new Planter().collect(camera({ h: 60 }))
    const high = new Planter().collect(camera({ h: 900 }))
    ok(low.bins.has('grass'), 'no grass grew at eye height')
    ok(!mid.bins.has('grass'), 'grass grew 60 m up')
    ok(mid.bins.has('tree'), 'no tree grew 60 m up')
    strictEqual(high.bins.size, 0)
  })

  /** Every plant collected is within the reach it was given. */
  test('keeps every plant within reach', () => {
    const cam = camera({ reach: 120 })
    const planter = new Planter()
    const flora = planter.collect(cam)
    const data = planter.data
    for (const bin of flora.bins.values()) {
      for (let i = 0; i < bin.count; i++) {
        const o = bin.offset / 4 + i * PLANT_INSTANCE
        const e = Math.hypot(data[o] - cam.x, data[o + 1] - cam.z, cam.h)
        ok(e <= 120 + 1e-6, `a plant sits ${e} m out`)
      }
    }
  })

  /**
   * A plant that fades out is drawn smaller as it nears the end of its reach,
   * so the far edge of the grass is not a line.
   */
  test('shrinks a fading plant towards the end of its reach', () => {
    // Thick meadow 200 m west and 100 m north, where the grass is unbroken.
    const cam = camera({ x: -200, z: 100, reach: 26 })
    const planter = new Planter()
    const flora = planter.collect(cam)
    const grass = flora.bins.get('grass')
    ok(grass !== undefined, 'no grass was collected')
    const data = planter.data
    let near = 0
    let far = 1
    for (let i = 0; i < grass.count; i++) {
      const o = grass.offset / 4 + i * PLANT_INSTANCE
      const e = Math.hypot(data[o] - cam.x, data[o + 1] - cam.z, cam.h)
      if (e < 10) {
        near = Math.max(near, data[o + 2])
      }
      if (e > 25) {
        far = Math.min(far, data[o + 2])
      }
    }
    ok(near > far, `the near grass is ${near} and the far ${far}`)
  })

  /**
   * The same chunk is asked for again as the viewer walks, so it is worked out
   * once and kept. Collecting twice from one place has to give one answer.
   */
  test('gives the same answer for the same camera', () => {
    const planter = new Planter()
    const first = planter.collect(camera())
    const firstUsed = first.used
    const firstData = planter.data.slice(0, firstUsed)
    const second = planter.collect(camera())
    strictEqual(second.used, firstUsed)
    ok(
      planter.data.slice(0, second.used).every((x, i) => x === firstData[i]),
      'the two answers differ',
    )
  })

  /**
   * A cone the camera can see cuts out the chunks behind it, so turning round
   * collects a different set from looking everywhere.
   */
  test('collects fewer plants inside a cone than all round', () => {
    const all = new Planter().collect(camera())
    const ahead = new Planter().collect(camera({ cull: [0, 1, 0.5] }))
    ok(total(ahead.bins) < total(all.bins), `${total(ahead.bins)} against ${total(all.bins)}`)
    ok(total(ahead.bins) > 0, 'the cone collected nothing')
  })

  /** A wide frame is too wide for the small plants to be worth drawing. */
  test('leaves out the fading plants in a wide frame', () => {
    const flora = new Planter().collect(camera({ frame: 200, reach: 400 }))
    strictEqual(flora.bins.get('grass'), undefined)
    strictEqual(flora.bins.get('flower'), undefined)
  })

  /** Each plant is drawn from a nearer or a further mesh as it recedes. */
  test('draws a tree from a further mesh as it recedes', () => {
    const near = new Planter().collect(camera({ x: -540, z: 640, reach: 100 }))
    const far = new Planter().collect(camera({ x: -540, z: 640, reach: 1200 }))
    ok(near.bins.has('tree'), [...near.bins.keys()].join())
    ok(far.bins.has('tree3'), [...far.bins.keys()].join())
  })

  /** A plant confined to a line of cells grows only along that line. */
  test('keeps a palm to the strip it grows on', () => {
    const planter = new Planter()
    const flora = planter.collect(camera({ x: 60, z: 600, reach: 900 }))
    const palms = flora.bins.get('palm')
    ok(palms !== undefined, [...flora.bins.keys()].join())
    const data = planter.data
    for (let i = 0; i < palms.count; i++) {
      const x = data[palms.offset / 4 + i * PLANT_INSTANCE]
      ok(x > 40 && x < 80, `a palm stands ${x} m east`)
    }
  })
})

/** A plant of one cell a chunk, so a test can ask for chunks cheaply. */
const sparse = () => ({
  cell: 1,
  n: 1,
  lod: [],
  sway: 0,
  seed: 1,
  size: 1,
  r: 10,
  map: new Map<string, Float32Array>(),
  f: () => 1,
})

describe('the chunks a plant keeps', () => {
  test('works a chunk out once and hands the same one back', () => {
    const plant = sparse()
    const first = chunk(plant, 0, 0)
    strictEqual(chunk(plant, 0, 0), first)
  })

  /**
   * Walking in one direction asks for new chunks forever, so the plant drops
   * what it kept once there are more than it will ever need at once, rather
   * than holding every chunk the walk crossed.
   */
  test('drops what it kept once it holds more than it needs', () => {
    const plant = sparse()
    let most = 0
    for (let i = 0; i < 9002; i++) {
      chunk(plant, i, 0)
      most = Math.max(most, plant.map.size)
    }
    ok(most > 9000, `it kept at most ${most}`)
    ok(plant.map.size < most, `it is still holding ${plant.map.size}`)
  })
})
