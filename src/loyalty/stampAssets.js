import positions from '../data/stamp-positions.json'
import stamp01 from '@ak-loyalty/stamp-01.png'
import stamp02 from '@ak-loyalty/stamp-02.png'
import stamp03 from '@ak-loyalty/stamp-03.png'
import stamp04 from '@ak-loyalty/stamp-04.png'
import stamp05 from '@ak-loyalty/stamp-05.png'
import stamp06 from '@ak-loyalty/stamp-06.png'
import stamp07 from '@ak-loyalty/stamp-07.png'
import stamp08 from '@ak-loyalty/stamp-08.png'

const STAMP_SRC = {
  1: stamp01,
  2: stamp02,
  3: stamp03,
  4: stamp04,
  5: stamp05,
  6: stamp06,
  7: stamp07,
  8: stamp08,
}

export const STAMP_SLOTS = positions.slots.map((slot) => ({
  ...slot,
  src: STAMP_SRC[slot.id],
}))

export const REWARD_SLOT = positions.reward
export const SCENE_ASPECT = `${positions.sceneSize[0]} / ${positions.sceneSize[1]}`
