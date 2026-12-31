/**
 * The dock: the quay, its piles, bollards and lamps, two gantry cranes, a
 * slipway and the containers waiting on the apron.
 *
 * It is one mesh standing at the harbour rather than a set of instances,
 * because none of it moves and one mesh is one draw.
 */

import { C, M } from '../mesh.ts'
import type { Define } from '../registry.ts'
import { boxes } from './ships.ts'

export const register = (def: Define): void => {
  const m = M()
  const concrete = [0.8, 0.76, 0.76] as const
  m.box([153, 2.2, 140], [83, 0.4, 6], concrete)
  for (let x = 84; x < 236; x += 11.5) {
    for (const z of [-5, 0, 5]) {
      m.tube([x, -2, 140 + z], [x, 1.9, 140 + z], 0.42, 0.42, 6, C.steel)
    }
  }
  for (let x = 80; x < 236; x += 14) {
    for (const s of [-1, 1]) {
      m.tube([x, 2.6, 140 + s * 5.4], [x, 3.05, 140 + s * 5.4], 0.22, 0.28, 6, C.gold)
    }
  }
  for (let x = 78; x < 236; x += 7) {
    for (const s of [-1, 1]) {
      m.box([x, 1.7, 140 + s * 6.1], [0.7, 0.7, 0.18], C.ink)
    }
  }
  for (let x = 88; x < 236; x += 36) {
    m.tube([x, 2.6, 135.2], [x, 9, 135.2], 0.1, 0.07, 5, C.steel)
      .box([x, 9, 136], [0.12, 0.08, 0.9], C.steel)
      .box([x, 8.9, 136.7], [0.2, 0.07, 0.25], [1, 1, 0.85])
  }
  const stack = M()
  boxes(stack, -13, 13, 6, 0, 3, 91)
  m.add(stack, 62, 0.02, 159)

  // The slipway, with a shed at the head of it.
  m.box([55, 3.5, 122], [5, 3.5, 9], [0.74, 0.36, 0.34])
  m.quad([49.6, 6.9, 112.6], [49.6, 6.9, 131.4], [55, 9.2, 131.4], [55, 9.2, 112.6], C.grey, [55, 5, 122]).quad(
    [60.4, 6.9, 112.6],
    [60.4, 6.9, 131.4],
    [55, 9.2, 131.4],
    [55, 9.2, 112.6],
    C.grey,
    [55, 5, 122],
  )
  m.box([60.05, 2.2, 122], [0.06, 2.2, 2.4], C.dark)

  const crane = M()
  for (const x of [-7, 7]) {
    for (const z of [-4.6, 4.6]) {
      crane.box([x, 11, z], [0.45, 11, 0.45], C.gold)
    }
    crane.box([x, 21.6, 0], [0.5, 0.6, 5], C.gold)
  }
  for (const z of [-4.6, 4.6]) {
    crane.box([0, 10, z], [7, 0.35, 0.35], C.gold).box([0, 21.6, z], [7, 0.5, 0.4], C.gold)
  }
  for (const x of [-1.6, 1.6]) {
    crane.box([x, 24, 9], [0.4, 0.7, 27], C.gold)
  }
  crane
    .box([0, 27, -6], [2.4, 2, 3.4], C.white)
    .tube([0, 34, 0], [0, 24.5, 34], 0.12, 0.12, 4, C.steel)
    .tube([0, 34, 0], [0, 24.5, -16], 0.12, 0.12, 4, C.steel)
    .box([0, 29.5, 0], [0.4, 5, 0.4], C.gold)
    .box([0, 23, 17], [1.3, 0.5, 1.6], C.ink)
    .tube([0.6, 23, 17], [0.6, 16.4, 17], 0.05, 0.05, 3, C.ink)
    .tube([-0.6, 23, 17], [-0.6, 16.4, 17], 0.05, 0.05, 3, C.ink)
    .box([0, 15, 17], [6.05, 1.28, 1.2], C.teal)
  m.add(crane, 168, 2.6, 140).add(crane, 208, 2.6, 140)
  def('dock', m, { shadow: 1, max: 6 })
}
