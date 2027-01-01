import { ok, strictEqual } from 'node:assert/strict'
import { describe, test } from 'node:test'
import { CARDINALS } from '../src/compass.ts'
import { type Arrow, arrowOf, arrowOutline, draggedTo, grabbed, labelAt } from '../src/windcompass.ts'
import { asDegrees } from '../src/angle.ts'

/** The compass these tests place pieces on, whose middle is at 100, 100. */
const SIZE = 200

/** How near a coordinate has to be to the middle to count as on the axis. */
const CLOSE = 1e-9

describe('labelAt', () => {
  test('puts north at the top of a compass facing north', () => {
    const [x, y] = labelAt(SIZE, 'north', asDegrees(0))
    ok(Math.abs(x - 100) < CLOSE && y < 100, `north sits at ${x}, ${y}`)
  })

  test('rides the labels round as the viewer turns', () => {
    const [northX, northY] = labelAt(SIZE, 'north', asDegrees(90))
    ok(northX < 100 && Math.abs(northY - 100) < CLOSE, 'north is not to the left of a compass facing east')
    const [eastX, eastY] = labelAt(SIZE, 'east', asDegrees(90))
    ok(Math.abs(eastX - 100) < CLOSE && eastY < 100, 'east is not at the top of a compass facing east')
  })

  test('keeps every label inside the compass', () => {
    for (const yaw of [0, 45, 90, 137, 180, 270]) {
      for (const which of CARDINALS) {
        const [x, y] = labelAt(SIZE, which, asDegrees(yaw))
        ok(Math.hypot(x - 100, y - 100) < 100, `${which} left the compass at yaw ${yaw}`)
      }
    }
  })
})

describe('arrowOf', () => {
  /**
   * The root of the arrow is where the wind comes from and its point is where
   * the wind is going, so the arrow crosses the compass away from the source. A
   * wind from the west blows east, and a wind from the north blows south.
   */
  test('roots the arrow at the source and points it the way the wind blows', () => {
    const west = arrowOf(SIZE, asDegrees(270), asDegrees(0))
    ok(west.root[0] < 100, `the root of a wind from the west sits at ${west.root[0]}`)
    ok(west.point[0] > 100, `the point of a wind from the west sits at ${west.point[0]}`)
    ok(Math.abs(west.root[1] - 100) < CLOSE && Math.abs(west.point[1] - 100) < CLOSE, 'the arrow left the axis')
    const north = arrowOf(SIZE, asDegrees(0), asDegrees(0))
    ok(north.root[1] < 100, `the root of a wind from the north sits at ${north.root[1]}`)
    ok(north.point[1] > 100, `the point of a wind from the north sits at ${north.point[1]}`)
  })

  /** The compass is turned to face the viewer's heading, so the arrow turns with it. */
  test('turns the arrow as the viewer turns', () => {
    const { root, point } = arrowOf(SIZE, asDegrees(270), asDegrees(90))
    ok(root[1] > 100, `the root of a wind from behind sits at ${root[1]}`)
    ok(point[1] < 100, `the point of a wind from behind sits at ${point[1]}`)
    ok(Math.abs(root[0] - 100) < CLOSE && Math.abs(point[0] - 100) < CLOSE, 'the arrow left the axis')
  })

  test('sets the two ends opposite each other about the middle', () => {
    for (const windFrom of [0, 73, 180, 241, 359]) {
      const { root, point } = arrowOf(SIZE, asDegrees(windFrom), asDegrees(31))
      ok(Math.abs(root[0] + point[0] - 200) < CLOSE, `the ends are not opposite across at ${windFrom}`)
      ok(Math.abs(root[1] + point[1] - 200) < CLOSE, `the ends are not opposite down at ${windFrom}`)
    }
  })
})

/** How far a corner of the arrow sits from the line the arrow runs along. */
const offsetOf = (arrow: Arrow, corner: readonly [number, number]): number => {
  const across = arrow.point[0] - arrow.root[0]
  const down = arrow.point[1] - arrow.root[1]
  return Math.abs((corner[0] - arrow.root[0]) * down - (corner[1] - arrow.root[1]) * across) / Math.hypot(across, down)
}

/** How far along the arrow a corner of it sits, as a fraction of its length. */
const alongOf = (arrow: Arrow, corner: readonly [number, number]): number => {
  const across = arrow.point[0] - arrow.root[0]
  const down = arrow.point[1] - arrow.root[1]
  return ((corner[0] - arrow.root[0]) * across + (corner[1] - arrow.root[1]) * down) / (across * across + down * down)
}

describe('arrowOutline', () => {
  test("starts at the arrow's point", () => {
    const arrow = arrowOf(SIZE, asDegrees(241), asDegrees(17))
    const [tip] = arrowOutline(arrow)
    ok(tip, 'the outline has no corners')
    ok(Math.hypot(tip[0] - arrow.point[0], tip[1] - arrow.point[1]) < CLOSE, `the outline starts at ${tip.join(', ')}`)
  })

  /**
   * An arrow is not a shape with two like ends: the end that flies is a point
   * and the end that trails is the widest of it. So the fletching's corners,
   * which stand furthest out from the line the arrow runs along, sit back at
   * the root rather than forward at the point.
   */
  test('spreads its widest corners at the root, not at the point', () => {
    const arrow = arrowOf(SIZE, asDegrees(241), asDegrees(17))
    const corners = arrowOutline(arrow)
    const widest = [...corners].sort((a, b) => offsetOf(arrow, b) - offsetOf(arrow, a)).slice(0, 2)
    for (const corner of widest) {
      ok(alongOf(arrow, corner) < 0.5, `a widest corner sits ${alongOf(arrow, corner)} along the arrow`)
    }
  })

  test('keeps every corner between the root and the point', () => {
    const arrow = arrowOf(SIZE, asDegrees(241), asDegrees(17))
    for (const corner of arrowOutline(arrow)) {
      const along = alongOf(arrow, corner)
      ok(along >= -CLOSE && along <= 1 + CLOSE, `a corner sits ${along} along the arrow`)
    }
  })

  /**
   * A wind from the east at a heading of north lies straight across the
   * compass, so the two sides of the arrow are a reflection in the line down
   * the middle of it, and a corner on one side has its match on the other.
   */
  test('draws both sides of the arrow alike', () => {
    const corners = arrowOutline(arrowOf(SIZE, asDegrees(90), asDegrees(0)))
    for (const corner of corners) {
      ok(
        corners.some(
          other => Math.abs(other[0] - corner[0]) < CLOSE && Math.abs(other[1] - (SIZE - corner[1])) < CLOSE,
        ),
        `the corner at ${corner.join(', ')} has no match across the arrow`,
      )
    }
  })
})

describe('grabbed', () => {
  test('takes hold of the end a press landed nearer', () => {
    const { root, point } = arrowOf(SIZE, asDegrees(270), asDegrees(0))
    strictEqual(grabbed(SIZE, asDegrees(270), asDegrees(0), root[0] - 4, root[1] + 3), 'root')
    strictEqual(grabbed(SIZE, asDegrees(270), asDegrees(0), point[0] + 4, point[1] - 3), 'point')
  })

  /** A press near the middle names no bearing, so it takes hold of nothing. */
  test('takes hold of neither end near the middle', () => {
    strictEqual(grabbed(SIZE, asDegrees(270), asDegrees(0), 104, 97), null)
  })
})

describe('draggedTo', () => {
  test('sets the wind to come from where the root was dragged', () => {
    strictEqual(draggedTo(SIZE, 'root', asDegrees(0), 160, 100), 90)
    strictEqual(draggedTo(SIZE, 'root', asDegrees(0), 100, 40), 0)
  })

  test('sets the wind to come from behind where the point was dragged', () => {
    strictEqual(draggedTo(SIZE, 'point', asDegrees(0), 160, 100), 270)
    strictEqual(draggedTo(SIZE, 'point', asDegrees(0), 100, 40), 180)
  })

  test('reads the drag against the heading the disc is turned to', () => {
    strictEqual(draggedTo(SIZE, 'root', asDegrees(90), 100, 40), 90)
  })

  /**
   * The range the compass is drawn for steps in whole degrees, so a drag gives
   * one. A point 30 to the right of the middle and 70 above it lies at
   * 23.199 degrees, which is 23 once rounded.
   */
  test('holds the bearing it gives to whole degrees', () => {
    strictEqual(draggedTo(SIZE, 'root', asDegrees(0), 130, 30), 23)
  })
})
