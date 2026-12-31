/**
 * The things that stand still: a person, a trackside pole, a lattice tower.
 *
 * A person is 1.7 m tall, which is what makes the horizon touch the top of
 * every head however far away it stands.
 */

import { C, M } from '../mesh.ts'
import type { Define } from '../registry.ts'

export const register = (def: Define): void => {
  def(
    'person',
    M()
      .box([0, 0.4, 0], [0.25, 0.4, 0.15], C.dark)
      .box([0, 1.08, 0], [0.25, 0.28, 0.15], C.gold)
      .box([0, 1.53, 0], [0.15, 0.17, 0.15], [0.55, 0.3, 0.24]),
    { shadow: 1 },
  )
  def(
    'pole',
    M().box([0, 4, 0], [0.12, 4, 0.12], [0.36, 0.22, 0.33]).box([0, 7.3, 0], [1.1, 0.09, 0.09], [0.36, 0.22, 0.33]),
    { shadow: 1 },
  )
  const tower = M()
  for (let i = 0; i < 6; i++) {
    tower.box([0, 5 + 10 * i, 0], [3, 5, 3], i % 2 ? [0.8, 0.2, 0.24] : C.white)
  }
  def('tower', tower.box([0, 63, 0], [4, 3, 4], C.dark), { shadow: 1 })
}
