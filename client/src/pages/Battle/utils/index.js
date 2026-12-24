import * as fp from 'fingerpose'
import * as handpose from '@tensorflow-models/handpose'

import gestures from '../gestures'

const GE = new fp.GestureEstimator(Object.values(gestures))

let handPoseModelPromise
const videoDetections = new WeakMap()

export const loadHandPoseModel = () => {
  if (!handPoseModelPromise) {
    handPoseModelPromise = handpose.load().catch((error) => {
      handPoseModelPromise = null
      throw error
    })
  }

  return handPoseModelPromise
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const jointAngle = (a, b, c) => {
  const ba = a.map((value, index) => value - b[index])
  const bc = c.map((value, index) => value - b[index])
  const dot = ba.reduce((sum, value, index) => sum + value * bc[index], 0)
  const magnitude = distance(ba, [0, 0, 0]) * distance(bc, [0, 0, 0])

  if (!magnitude) return 0

  return (Math.acos(Math.max(-1, Math.min(1, dot / magnitude))) * 180) / Math.PI
}

const getFingerMetrics = (landmarks, indices) => {
  const points = indices.map((index) => landmarks[index])
  const [base, pip, dip, tip] = points
  const angle = jointAngle(base, pip, dip)
  const pathLength = points
    .slice(1)
    .reduce((sum, point, index) => sum + distance(points[index], point), 0)
  const straightness = distance(base, tip) / pathLength

  return {
    angle: Math.round(angle),
    straightness: Number(straightness.toFixed(2)),
    state:
      angle >= 145 && straightness >= 0.82
        ? 'extended'
        : angle <= 130 || straightness <= 0.72
          ? 'curled'
          : 'uncertain',
  }
}

const classifyGesture = (landmarks, poseData) => {
  const metrics = {
    Thumb: getFingerMetrics(landmarks, [1, 2, 3, 4]),
    Index: getFingerMetrics(landmarks, [5, 6, 7, 8]),
    Middle: getFingerMetrics(landmarks, [9, 10, 11, 12]),
    Ring: getFingerMetrics(landmarks, [13, 14, 15, 16]),
    Pinky: getFingerMetrics(landmarks, [17, 18, 19, 20]),
  }
  const fingers = Object.fromEntries(poseData.map(([finger, curl, dir]) => [finger, { curl, dir }]))
  const curled = (finger) =>
    finger === 'Thumb'
      ? ['Full Curl', 'Half Curl'].includes(fingers.Thumb?.curl)
      : metrics[finger].state === 'curled'
  const extended = (finger) =>
    finger === 'Thumb' ? fingers.Thumb?.curl === 'No Curl' : metrics[finger].state === 'extended'
  const up = (finger) =>
    ['Vertical Up', 'Diagonal Up Left', 'Diagonal Up Right'].includes(fingers[finger]?.dir)
  const down = (finger) =>
    ['Vertical Down', 'Diagonal Down Left', 'Diagonal Down Right'].includes(fingers[finger]?.dir)

  const fourFingers = ['Index', 'Middle', 'Ring', 'Pinky']

  let result = null

  if (
    ['Index', 'Middle', 'Ring'].every(curled) &&
    extended('Pinky') &&
    up('Pinky') &&
    curled('Thumb')
  )
    result = 'bird'
  else if (fourFingers.every(curled) && extended('Thumb') && down('Thumb')) result = 'tree'
  else if (fourFingers.every(curled) && curled('Thumb')) result = 'rock'
  else if (extended('Index') && extended('Middle') && curled('Ring') && curled('Pinky'))
    result = 'scissors'
  else if (fourFingers.every(extended)) result = 'paper'

  return result
}

export const detect = async (net, webCamRef) => {
  const video = webCamRef.current?.video

  if (!net || !video || video.readyState !== 4) return null

  const existing = videoDetections.get(video)
  if (existing?.inFlight) return existing.inFlight
  if (existing?.frameTime === video.currentTime) return existing.result

  const detection = { frameTime: video.currentTime, result: null, inFlight: null }
  detection.inFlight = (async () => {
    try {
      const hands = await net.estimateHands(video)
      if (!hands.length) return null

      const gesture = await GE.estimate(hands[0].landmarks, 0)
      return classifyGesture(hands[0].landmarks, gesture.poseData)
    } finally {
      detection.inFlight = null
    }
  })()

  videoDetections.set(video, detection)
  detection.result = await detection.inFlight
  return detection.result
}
