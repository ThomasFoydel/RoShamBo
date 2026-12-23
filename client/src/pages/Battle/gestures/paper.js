import { Finger, FingerCurl, FingerDirection, GestureDescription } from 'fingerpose'

export const paperGesture = new GestureDescription('paper')

for (let finger of [Finger.Index, Finger.Middle, Finger.Ring, Finger.Pinky]) {
  paperGesture.addCurl(finger, FingerCurl.NoCurl, 1)
  paperGesture.addCurl(finger, FingerCurl.HalfCurl, -0.5)
  paperGesture.addCurl(finger, FingerCurl.FullCurl, -1)
  paperGesture.addDirection(finger, FingerDirection.VerticalUp, 1)
  paperGesture.addDirection(finger, FingerDirection.DiagonalUpLeft, 0.8)
  paperGesture.addDirection(finger, FingerDirection.DiagonalUpRight, 0.8)
}
