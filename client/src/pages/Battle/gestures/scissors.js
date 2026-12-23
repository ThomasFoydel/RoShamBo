import { Finger, FingerCurl, GestureDescription } from 'fingerpose'

export const scissorsGesture = new GestureDescription('scissors')

scissorsGesture.addCurl(Finger.Index, FingerCurl.NoCurl, 1)
scissorsGesture.addCurl(Finger.Index, FingerCurl.FullCurl, -1)
scissorsGesture.addCurl(Finger.Middle, FingerCurl.NoCurl, 1)
scissorsGesture.addCurl(Finger.Middle, FingerCurl.HalfCurl, -0.5)
scissorsGesture.addCurl(Finger.Middle, FingerCurl.FullCurl, -1)
scissorsGesture.addCurl(Finger.Ring, FingerCurl.NoCurl, -1)
scissorsGesture.addCurl(Finger.Ring, FingerCurl.FullCurl, 1)
scissorsGesture.addCurl(Finger.Pinky, FingerCurl.NoCurl, -1)
scissorsGesture.addCurl(Finger.Pinky, FingerCurl.FullCurl, 1)
scissorsGesture.addCurl(Finger.Thumb, FingerCurl.NoCurl, -0.2)
