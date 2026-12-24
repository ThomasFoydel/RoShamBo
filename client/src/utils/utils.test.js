import { isDev, playSound } from './utils'

describe('isDev', () => {
  const originalNodeEnv = process.env.NODE_ENV

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv
    jest.restoreAllMocks()
  })

  test('returns true in development', () => {
    process.env.NODE_ENV = 'development'
    expect(isDev()).toBe(true)
  })

  test('returns false outside development', () => {
    process.env.NODE_ENV = 'production'
    expect(isDev()).toBe(false)
  })
})

describe('playSound', () => {
  test('resets playback and plays the sound', () => {
    const sound = {
      currentTime: 12,
      play: jest.fn(),
    }

    playSound(sound)

    expect(sound.currentTime).toBe(0)
    expect(sound.play).toHaveBeenCalledTimes(1)
  })
})
