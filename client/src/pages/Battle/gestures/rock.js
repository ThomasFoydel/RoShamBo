import { Finger, FingerCurl, FingerDirection, GestureDescription } from 'fingerpose'

export const rockGesture = new GestureDescription('rock')

for (let finger of [Finger.Index, Finger.Middle, Finger.Ring]) {
  rockGesture.addCurl(finger, FingerCurl.NoCurl, -1)
  rockGesture.addCurl(finger, FingerCurl.FullCurl, 0.75)
}

rockGesture.addCurl(Finger.Pinky, FingerCurl.FullCurl, 2)
rockGesture.addCurl(Finger.Pinky, FingerCurl.HalfCurl, -1)
rockGesture.addCurl(Finger.Pinky, FingerCurl.NoCurl, -2)

rockGesture.addCurl(Finger.Thumb, FingerCurl.HalfCurl, 1)
rockGesture.addCurl(Finger.Thumb, FingerCurl.FullCurl, 1.2)
rockGesture.addDirection(Finger.Middle, FingerDirection.VerticalUp, 1)
rockGesture.addDirection(Finger.Middle, FingerDirection.VerticalDown, 1)
rockGesture.addDirection(Finger.Thumb, FingerDirection.VerticalDown, -1)
rockGesture.addDirection(Finger.Middle, FingerDirection.HorizontalLeft, -1)
rockGesture.addDirection(Finger.Middle, FingerDirection.HorizontalRight, -1)
