import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ComputerBattle from './ComputerBattle'
import soundFx from 'assets/audio/fx'
import themeAudio from 'assets/audio/themes'
import weaponAudio from 'assets/audio/weapons'
import { detect, loadHandPoseModel } from './utils'

jest.mock('assets/audio/fx', () => {
  const audio = () => ({
    paused: true,
    currentTime: 0,
    volume: 1,
    play: jest.fn(),
    pause: jest.fn(),
  })
  return {
    __esModule: true,
    default: {
      tie: audio(),
      win: audio(),
      lose: audio(),
      count: audio(),
      shoot: audio(),
      fight: audio(),
      shootLong: audio(),
      fightShort: audio(),
    },
  }
})

jest.mock('assets/audio/themes', () => ({
  __esModule: true,
  default: {
    battle: {
      paused: true,
      currentTime: 0,
      volume: 1,
      play: jest.fn(),
      pause: jest.fn(),
    },
    battle2: {},
  },
}))

jest.mock('assets/audio/weapons', () => {
  const audio = () => ({
    currentTime: 0,
    volume: 1,
    play: jest.fn(),
    pause: jest.fn(),
  })
  return {
    __esModule: true,
    default: {
      rock: audio(),
      paper: audio(),
      scissors: audio(),
      bird: audio(),
      tree: audio(),
    },
  }
})

jest.mock('assets/images/robot.svg', () => 'robot.svg')
jest.mock('assets/images/weapons', () => ({
  __esModule: true,
  default: {
    blank: 'blank.svg',
    rock: 'rock.svg',
    paper: 'paper.svg',
    scissors: 'scissors.svg',
    bird: 'bird.svg',
    tree: 'tree.svg',
  },
}))
jest.mock('react-webcam', () => {
  const React = require('react')
  return React.forwardRef(function Webcam(_, ref) {
    return React.createElement('div', { ref, 'data-testid': 'webcam' })
  })
})
jest.mock('./utils', () => ({
  detect: jest.fn(),
  loadHandPoseModel: jest.fn(),
}))
jest.mock('customHooks/useClasses', () => () => ({
  gameGrid: 'gameGrid',
  robotSection: 'robotSection',
  robot: 'robot',
  robotImg: 'robotImg',
  healthbarContainer: 'healthbarContainer',
  healthbar: 'healthbar',
  gameDialog: 'gameDialog',
  dialogTop: 'dialogTop',
  startBtn: 'startBtn',
  iconContainer: 'iconContainer',
  weaponIcon: 'weaponIcon',
  userWeapon: 'userWeapon',
  userSection: 'userSection',
  webcamSection: 'webcamSection',
  webcam: 'webcam',
  countDown: 'countDown',
  messageSection: 'messageSection',
}))

describe('ComputerBattle', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    themeAudio.battle.paused = true
    loadHandPoseModel.mockResolvedValue({})
  })

  test('renders the initial challenge, robot, webcam, weapons, and full health bars', async () => {
    const { container } = render(<ComputerBattle />)

    expect(screen.getByText('You dare to challenge me, human?')).toBeTruthy()
    expect(screen.getByText('click the button to start')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'robot opponent' })).toBeTruthy()
    expect(screen.getByTestId('webcam')).toBeTruthy()
    expect(screen.getAllByRole('img', { name: 'your weapon' })).toHaveLength(2)

    const healthbars = container.querySelectorAll('.healthbar')
    expect(healthbars).toHaveLength(2)
    healthbars.forEach((healthbar) => {
      expect(healthbar.style.width).toBe('100%')
    })

    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())
    expect(loadHandPoseModel).toHaveBeenCalledTimes(1)
  })

  test('starts a bout when Begin is clicked', async () => {
    render(<ComputerBattle />)

    const beginButton = await screen.findByRole('button', { name: 'Begin' })

    act(() => {
      fireEvent.click(beginButton)
    })

    expect(screen.getByText('choose your weapon')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    expect(themeAudio.battle.play).toHaveBeenCalledTimes(1)
    expect(soundFx.count.play).toHaveBeenCalledTimes(1)
  })

  test('detects a rock throw and damages the robot when it throws scissors', async () => {
    jest.useFakeTimers()
    detect.mockResolvedValue('rock')
    jest.spyOn(Math, 'random').mockReturnValue(0.99)

    try {
      const { container } = render(<ComputerBattle />)
      fireEvent.click(await screen.findByRole('button', { name: 'Begin' }))

      for (let i = 0; i < 3; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000)
          await Promise.resolve()
        })
      }

      await act(async () => {
        jest.advanceTimersByTime(500)
        await Promise.resolve()
      })

      expect(detect).toHaveBeenCalled()
      expect(screen.getByText('You threw rock')).toBeTruthy()

      await act(async () => {
        jest.advanceTimersByTime(1600)
      })

      expect(screen.getByText(/ROBOT TOOK 30 DAMAGE/)).toBeTruthy()
      expect(container.querySelectorAll('.healthbar')[0].style.width).toBe('70%')
    } finally {
      jest.useRealTimers()
      jest.restoreAllMocks()
    }
  })

  test('shows a message when no gesture is detected after all attempts', async () => {
    const { unmount } = render(<ComputerBattle />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())

    jest.useFakeTimers()
    detect.mockResolvedValue(null)

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Begin' }))

      for (let i = 0; i < 3; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000)
          await Promise.resolve()
        })
      }

      await act(async () => {
        jest.advanceTimersByTime(500)
        await Promise.resolve()
      })

      for (let i = 0; i < 25; i++) {
        await act(async () => {
          jest.advanceTimersByTime(200)
          await Promise.resolve()
        })
      }

      expect(detect).toHaveBeenCalledTimes(25)
      expect(screen.getByText('I couldnt see what you were throwing!')).toBeTruthy()
    } finally {
      unmount()
      jest.useRealTimers()
    }
  })

  test('does no damage when both players throw rock', async () => {
    const { container, unmount } = render(<ComputerBattle />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())

    jest.useFakeTimers()
    detect.mockResolvedValue('rock')
    jest.spyOn(Math, 'random').mockReturnValue(0.4)

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Begin' }))

      for (let i = 0; i < 3; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000)
          await Promise.resolve()
        })
      }

      await act(async () => {
        jest.advanceTimersByTime(500)
        await Promise.resolve()
      })

      await act(async () => {
        jest.advanceTimersByTime(1600)
      })

      expect(screen.getByText(/NO DAMAGE/)).toBeTruthy()
      container.querySelectorAll('.healthbar').forEach((healthbar) => {
        expect(healthbar.style.width).toBe('100%')
      })
    } finally {
      unmount()
      jest.useRealTimers()
      jest.restoreAllMocks()
    }
  })

  test('damages the player when the robot throws paper against rock', async () => {
    const { container, unmount } = render(<ComputerBattle />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())

    jest.useFakeTimers()
    detect.mockResolvedValue('rock')
    jest.spyOn(Math, 'random').mockReturnValue(0)

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Begin' }))

      for (let i = 0; i < 3; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000)
          await Promise.resolve()
        })
      }

      await act(async () => {
        jest.advanceTimersByTime(500)
        await Promise.resolve()
      })

      await act(async () => {
        jest.advanceTimersByTime(1600)
      })

      expect(screen.getByText(/YOU TOOK 20 DAMAGE/)).toBeTruthy()
      expect(container.querySelectorAll('.healthbar')[1].style.width).toBe('80%')
    } finally {
      unmount()
      jest.useRealTimers()
      jest.restoreAllMocks()
    }
  })

  test('ends the game and plays the victory sound when the robot reaches zero health', async () => {
    const { container, unmount } = render(<ComputerBattle />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())

    jest.useFakeTimers()
    detect.mockResolvedValue('rock')
    jest.spyOn(Math, 'random').mockReturnValue(0.99)

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Begin' }))

      for (let round = 0; round < 4; round++) {
        for (let i = 0; i < 3; i++) {
          await act(async () => {
            jest.advanceTimersByTime(1000)
            await Promise.resolve()
          })
        }

        await act(async () => {
          jest.advanceTimersByTime(500)
          await Promise.resolve()
        })

        await act(async () => {
          jest.advanceTimersByTime(1600)
        })

        await act(async () => {
          jest.advanceTimersByTime(1800)
        })
      }

      expect(container.querySelectorAll('.healthbar')[0].style.width).toBe('0%')
      expect(screen.getByText('YOU WON!!')).toBeTruthy()
      expect(soundFx.win.play).toHaveBeenCalledTimes(1)

      await act(async () => {
        jest.advanceTimersByTime(3000)
      })

      expect(screen.getByText('Play again?')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy()
    } finally {
      unmount()
      jest.useRealTimers()
      jest.restoreAllMocks()
    }
  })

  test('pauses audio and mutes sound effects when unmounted', async () => {
    const { unmount } = render(<ComputerBattle />)

    await waitFor(() => expect(loadHandPoseModel).toHaveBeenCalled())

    unmount()

    expect(themeAudio.battle.pause).toHaveBeenCalledTimes(1)
    Object.values(soundFx).forEach((audio) => {
      expect(audio.volume).toBe(0)
    })
    Object.values(weaponAudio).forEach((audio) => {
      expect(audio.volume).toBe(0)
    })
  })

  test('ends the game and plays the defeat sound when the player reaches zero health', async () => {
    const { container, unmount } = render(<ComputerBattle />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())

    jest.useFakeTimers()
    detect.mockResolvedValue('tree')
    jest.spyOn(Math, 'random').mockReturnValue(0)

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Begin' }))

      for (let round = 0; round < 4; round++) {
        for (let i = 0; i < 3; i++) {
          await act(async () => {
            jest.advanceTimersByTime(1000)
            await Promise.resolve()
          })
        }

        await act(async () => {
          jest.advanceTimersByTime(500)
          await Promise.resolve()
        })

        await act(async () => {
          jest.advanceTimersByTime(1600)
        })

        await act(async () => {
          jest.advanceTimersByTime(1800)
        })
      }

      expect(container.querySelectorAll('.healthbar')[1].style.width).toBe('0%')
      expect(screen.getByText('YOU LOST!!')).toBeTruthy()
      expect(soundFx.lose.play).toHaveBeenCalledTimes(1)

      await act(async () => {
        jest.advanceTimersByTime(3000)
      })

      expect(screen.getByText('Play again?')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy()
    } finally {
      unmount()
      jest.useRealTimers()
      jest.restoreAllMocks()
    }
  })

  test('handles an already-playing battle and fight track with a 20-damage win', async () => {
    const { container, unmount } = render(<ComputerBattle />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Begin' })).toBeTruthy())

    jest.useFakeTimers()
    detect.mockResolvedValue('rock')
    jest.spyOn(Math, 'random').mockReturnValue(0.2)
    themeAudio.battle.paused = false
    soundFx.fight.paused = false

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Begin' }))

      expect(themeAudio.battle.play).not.toHaveBeenCalled()

      for (let i = 0; i < 3; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000)
          await Promise.resolve()
        })
      }

      await act(async () => {
        jest.advanceTimersByTime(500)
        await Promise.resolve()
      })

      await act(async () => {
        jest.advanceTimersByTime(0)
      })

      expect(soundFx.fight.pause).toHaveBeenCalledTimes(1)

      await act(async () => {
        jest.advanceTimersByTime(1600)
      })

      expect(screen.getByText(/ROBOT TOOK 20 DAMAGE/)).toBeTruthy()
      expect(container.querySelectorAll('.healthbar')[0].style.width).toBe('80%')
    } finally {
      unmount()
      jest.useRealTimers()
      jest.restoreAllMocks()
    }
  })
})
