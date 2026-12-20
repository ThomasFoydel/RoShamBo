import { birdGesture } from './bird'
import { paperGesture } from './paper'
import { rockGesture } from './rock'
import { scissorsGesture } from './scissors'
import { treeGesture } from './tree'

const gestures = {
  rock: rockGesture,
  bird: birdGesture,
  tree: treeGesture,
  paper: paperGesture,
  scissors: scissorsGesture,
}

export default gestures
