jest.mock('@tensorflow-models/handpose', () => ({
  load: jest.fn(),
}))

jest.mock('fingerpose', () => {
  const actual = jest.requireActual('fingerpose')
  const mockEstimate = jest.fn()

  return {
    ...actual,
    __mockEstimate: mockEstimate,
    GestureEstimator: jest.fn().mockImplementation(() => ({
      estimate: mockEstimate,
    })),
  }
})

import { __mockEstimate as mockEstimate } from 'fingerpose'
import { load } from '@tensorflow-models/handpose'
import { detect, loadHandPoseModel } from './index'

describe('hand gesture detection', () => {
  let estimate
  let net
  let video
  let webCamRef

  beforeEach(() => {
    estimate = mockEstimate
    estimate.mockReset()
    net = { estimateHands: jest.fn() }
    video = { readyState: 4, currentTime: 1 }
    webCamRef = { current: { video } }
  })

  test('returns null when the model is missing', async () => {
    await expect(detect(null, webCamRef)).resolves.toBeNull()
    expect(net.estimateHands).not.toHaveBeenCalled()
  })

  test('returns null when the video is missing', async () => {
    await expect(detect(net, { current: null })).resolves.toBeNull()
    expect(net.estimateHands).not.toHaveBeenCalled()
  })

  test('returns null when the video is not ready', async () => {
    video.readyState = 3

    await expect(detect(net, webCamRef)).resolves.toBeNull()
    expect(net.estimateHands).not.toHaveBeenCalled()
  })

  test('returns null when no hand is detected', async () => {
    net.estimateHands.mockResolvedValue([])

    await expect(detect(net, webCamRef)).resolves.toBeNull()
    expect(net.estimateHands).toHaveBeenCalledTimes(1)
    expect(estimate).not.toHaveBeenCalled()
  })

  test('shares an in-flight detection for repeated calls on the same frame', async () => {
    let resolveHands
    net.estimateHands.mockReturnValue(
      new Promise((resolve) => {
        resolveHands = resolve
      })
    )

    const firstDetection = detect(net, webCamRef)
    const secondDetection = detect(net, webCamRef)

    expect(net.estimateHands).toHaveBeenCalledTimes(1)

    resolveHands([{ landmarks: Array.from({ length: 21 }, (_, index) => [index, 0, 0]) }])
    estimate.mockReturnValue({ poseData: [] })

    await expect(firstDetection).resolves.toBe('paper')
    await expect(secondDetection).resolves.toBe('paper')
    expect(estimate).toHaveBeenCalledTimes(1)
  })

  test('reuses the result for an already-processed video frame', async () => {
    net.estimateHands.mockResolvedValue([
      { landmarks: Array.from({ length: 21 }, (_, index) => [index, 0, 0]) },
    ])
    estimate.mockReturnValue({ poseData: [] })

    await detect(net, webCamRef)
    await detect(net, webCamRef)

    expect(net.estimateHands).toHaveBeenCalledTimes(1)
    expect(estimate).toHaveBeenCalledTimes(1)
  })

  test('runs detection again when the video advances to a new frame', async () => {
    net.estimateHands.mockResolvedValue([
      { landmarks: Array.from({ length: 21 }, (_, index) => [index, 0, 0]) },
    ])
    estimate.mockReturnValue({ poseData: [] })

    await detect(net, webCamRef)
    video.currentTime = 2
    await detect(net, webCamRef)

    expect(net.estimateHands).toHaveBeenCalledTimes(2)
    expect(estimate).toHaveBeenCalledTimes(2)
  })
})

describe('HandPose model loading', () => {
  beforeEach(() => {
    load.mockReset()
  })

  test('retries failed loads and caches the successfully loaded model', async () => {
    const error = new Error('Model loading failed')
    const model = { estimateHands: jest.fn() }

    load.mockRejectedValueOnce(error)

    await expect(loadHandPoseModel()).rejects.toBe(error)
    expect(load).toHaveBeenCalledTimes(1)

    load.mockResolvedValue(model)

    const firstLoad = loadHandPoseModel()
    const secondLoad = loadHandPoseModel()

    expect(load).toHaveBeenCalledTimes(2)
    await expect(firstLoad).resolves.toBe(model)
    await expect(secondLoad).resolves.toBe(model)
    expect(load).toHaveBeenCalledTimes(2)
  })
})
