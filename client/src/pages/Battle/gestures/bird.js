import { Finger, FingerCurl, FingerDirection, GestureDescription } from 'fingerpose'

export const birdGesture = new GestureDescription('bird')

for (let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
  birdGesture.addCurl(finger, FingerCurl.FullCurl, 2)
  birdGesture.addCurl(finger, FingerCurl.HalfCurl, 0.5)
  birdGesture.addCurl(finger, FingerCurl.NoCurl, -3)
}

birdGesture.addCurl(Finger.Pinky, FingerCurl.NoCurl, 8)
birdGesture.addCurl(Finger.Pinky, FingerCurl.HalfCurl, 4)
birdGesture.addCurl(Finger.Pinky, FingerCurl.FullCurl, 2)

birdGesture.addDirection(Finger.Pinky, FingerDirection.VerticalUp, 2)
birdGesture.addDirection(Finger.Pinky, FingerDirection.DiagonalUpLeft, 2)
birdGesture.addDirection(Finger.Pinky, FingerDirection.DiagonalUpRight, 2)
birdGesture.addDirection(Finger.Pinky, FingerDirection.VerticalDown, -3)
birdGesture.addDirection(Finger.Pinky, FingerDirection.DiagonalDownLeft, -3)
birdGesture.addDirection(Finger.Pinky, FingerDirection.DiagonalDownRight, -3)
