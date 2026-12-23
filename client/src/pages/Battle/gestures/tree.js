import { Finger, FingerCurl, FingerDirection, GestureDescription } from 'fingerpose'

export const treeGesture = new GestureDescription('tree')

for (let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
  treeGesture.addCurl(finger, FingerCurl.FullCurl, 2)
  treeGesture.addCurl(finger, FingerCurl.HalfCurl, 1)
  treeGesture.addCurl(finger, FingerCurl.NoCurl, -2)
}

treeGesture.addCurl(Finger.Thumb, FingerCurl.NoCurl, 2)
treeGesture.addCurl(Finger.Thumb, FingerCurl.HalfCurl, -1)
treeGesture.addCurl(Finger.Thumb, FingerCurl.FullCurl, -2)

treeGesture.addDirection(Finger.Thumb, FingerDirection.VerticalDown, 3)
treeGesture.addDirection(Finger.Thumb, FingerDirection.DiagonalDownLeft, 2)
treeGesture.addDirection(Finger.Thumb, FingerDirection.DiagonalDownRight, 2)
treeGesture.addDirection(Finger.Thumb, FingerDirection.VerticalUp, -3)
treeGesture.addDirection(Finger.Thumb, FingerDirection.DiagonalUpLeft, -3)
treeGesture.addDirection(Finger.Thumb, FingerDirection.DiagonalUpRight, -3)
treeGesture.addDirection(Finger.Thumb, FingerDirection.HorizontalLeft, -2)
treeGesture.addDirection(Finger.Thumb, FingerDirection.HorizontalRight, -2)
