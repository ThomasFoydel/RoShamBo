import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CTX } from 'context/Store'
import RandomBattle from './RandomBattle'
import { loadHandPoseModel } from './utils'
import axios from 'axios'
import { toast } from 'react-toastify'

jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
}))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn() },
}))

jest.mock('assets/audio/fx', () => ({
  __esModule: true,
  default: {
    tie: { play: jest.fn() },
    win: { play: jest.fn() },
    lose: { play: jest.fn() },
    fightShort: { play: jest.fn() },
  },
}))
jest.mock('assets/audio/weapons', () => ({
  __esModule: true,
  default: {
    rock: { play: jest.fn() },
    paper: { play: jest.fn() },
    scissors: { play: jest.fn() },
    bird: { play: jest.fn() },
    tree: { play: jest.fn() },
  },
}))
jest.mock('assets/images/weapons', () => ({
  __esModule: true,
  default: { blank: 'blank.svg', rock: 'rock.svg', paper: 'paper.svg' },
}))
jest.mock('assets/videos/loadingblue.mp4', () => 'loadingblue.mp4')
jest.mock('react-webcam', () => {
  const React = require('react')
  return React.forwardRef(function Webcam({ onUserMedia }, ref) {
    return React.createElement(
      'button',
      {
        ref,
        'data-testid': 'webcam',
        onClick: () => onUserMedia(globalThis.randomBattleStream),
      },
      'webcam'
    )
  })
})
jest.mock('peerjs', () => ({
  __esModule: true,
  default: class MockPeer {
    constructor() {
      this.on = jest.fn((event, callback) => {
        globalThis.randomBattlePeerHandlers[event] = callback
      })
      this.destroy = jest.fn()
      globalThis.randomBattlePeers.push(this)
    }
  },
}))
jest.mock('./utils', () => ({ detect: jest.fn(), loadHandPoseModel: jest.fn() }))
jest.mock('./Video', () => () => <div data-testid="opponent-video" />)
jest.mock('utils/utils', () => ({ playSound: jest.fn() }))
jest.mock('customHooks/useClasses', () => () => ({
  randomBattle: 'randomBattle',
  playerContainer: 'playerContainer',
  opponentContainer: 'opponentContainer',
  videoContainer: 'videoContainer',
  iconLayer: 'iconLayer',
  randoChoiceIcon: 'randoChoiceIcon',
  myChoiceIcon: 'myChoiceIcon',
  healthbarContainer: 'healthbarContainer',
  healthbar: 'healthbar',
  playerName: 'playerName',
  dialogSection: 'dialogSection',
  dialog: 'dialog',
  dialogTop: 'dialogTop',
  dialogTitle: 'dialogTitle',
  messenger: 'messenger',
  messages: 'messages',
  message: 'message',
  messageInput: 'messageInput',
  controls: 'controls',
  controlBtn: 'controlBtn',
  readyBtn: 'readyBtn',
}))

globalThis.randomBattlePeers = []

const createSocket = () => ({
  id: 'socket-1',
  on: jest.fn(),
  off: jest.fn(),
  emit: jest.fn(),
})

const renderBattle = (socket = createSocket()) => {
  const state = {
    auth: { token: 'test-token' },
    user: { id: 'user-1', name: 'Alice' },
  }
  const view = render(
    <CTX.Provider value={[state, jest.fn()]}>
      <RandomBattle props={{ socketRef: { current: socket } }} />
    </CTX.Provider>
  )
  return { ...view, socket }
}

describe('RandomBattle', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    axios.get.mockResolvedValue({ data: { friendship: null } })
    axios.post.mockResolvedValue({ data: {} })
    toast.error.mockClear()
    globalThis.randomBattlePeerHandlers = {}
    globalThis.randomBattlePeers = []
    globalThis.randomBattleStream = {
      getVideoTracks: () => [{ enabled: true }],
      getAudioTracks: () => [{ enabled: true }],
    }
    loadHandPoseModel.mockResolvedValue({})
  })

  test('renders the initial battle layout and full health bars', () => {
    const { container } = renderBattle()

    expect(screen.getByText('RANDOM BATTLE')).toBeTruthy()
    expect(screen.getAllByTestId('opponent-video')).toHaveLength(2)
    expect(screen.getByTestId('webcam')).toBeTruthy()
    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'rando choice: null' })).toBeTruthy()
    expect(container.querySelectorAll('.healthbar')).toHaveLength(2)
    container.querySelectorAll('.healthbar').forEach((bar) => {
      expect(bar.style.width).toBe('100%')
    })
    expect(screen.queryByRole('button', { name: "I'm ready" })).toBeNull()
  })

  test('toggles camera and microphone tracks after webcam media loads', async () => {
    const videoTrack = { enabled: true }
    const audioTrack = { enabled: true }
    globalThis.randomBattleStream = {
      getVideoTracks: () => [videoTrack],
      getAudioTracks: () => [audioTrack],
    }
    renderBattle()

    await act(async () => fireEvent.click(screen.getByTestId('webcam')))
    await waitFor(() => expect(loadHandPoseModel).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('button', { name: /stop/i })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /stop/i }))
    expect(videoTrack.enabled).toBe(false)
    expect(screen.getByRole('button', { name: /start/i })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /mute/i }))
    expect(audioTrack.enabled).toBe(false)
    expect(screen.getByRole('button', { name: /unmute/i })).toBeTruthy()
  })

  test('joins the random matchmaking pool when ready', async () => {
    const { socket } = renderBattle()
    await act(async () => fireEvent.click(screen.getByTestId('webcam')))
    await waitFor(() => expect(screen.getByRole('button', { name: "I'm ready" })).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: "I'm ready" }))
    expect(globalThis.randomBattlePeerHandlers.open).toBeTruthy()

    act(() => globalThis.randomBattlePeerHandlers.open('peer-123'))
    expect(socket.emit).toHaveBeenCalledWith('join-random-pool', { peerId: 'peer-123' })
  })

  test('shows the waiting state after joining the matchmaking pool', async () => {
    const { socket } = renderBattle()
    await act(async () => fireEvent.click(screen.getByTestId('webcam')))

    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('randombattle-pooljoined', expect.any(Function))
    )

    const handler = socket.on.mock.calls.find(([event]) => event === 'randombattle-pooljoined')[1]

    act(() => handler())

    expect(screen.getByText('Waiting for opponent...')).toBeTruthy()
    expect(screen.queryByRole('button', { name: "I'm ready" })).toBeNull()
  })

  test('returns to matchmaking when the opponent leaves', async () => {
    const { socket } = renderBattle()
    await act(async () => fireEvent.click(screen.getByTestId('webcam')))

    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('randombattle-pooljoined', expect.any(Function))
    )

    const poolHandler = socket.on.mock.calls.find(
      ([event]) => event === 'randombattle-pooljoined'
    )[1]
    act(() => poolHandler())

    expect(screen.getByText('Waiting for opponent...')).toBeTruthy()

    const leaveHandler = socket.on.mock.calls.find(
      ([event]) => event === 'rando-left-the-building'
    )[1]
    act(() => leaveHandler())

    expect(screen.getByRole('button', { name: "I'm ready" })).toBeTruthy()
    expect(screen.queryByText('Waiting for opponent...')).toBeNull()
  })

  test('displays the opponent weapon after a tied round', async () => {
    const { socket } = renderBattle()
    await act(async () => fireEvent.click(screen.getByTestId('webcam')))

    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('randombattle-roundoutcome', expect.any(Function))
    )

    const handler = socket.on.mock.calls.find(([event]) => event === 'randombattle-roundoutcome')[1]

    await act(async () => {
      await handler({ tie: true, tieWeapon: 'rock', gameOver: false })
    })

    expect(screen.getByRole('img', { name: 'rando choice: rock' })).toBeTruthy()
  })

  test('updates health bars and opponent weapon after a non-tied round', async () => {
    const { socket } = renderBattle()
    await act(async () => fireEvent.click(screen.getByTestId('webcam')))

    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('randombattle-roundoutcome', expect.any(Function))
    )

    const handler = socket.on.mock.calls.find(([event]) => event === 'randombattle-roundoutcome')[1]

    await act(async () => {
      await handler({
        tie: false,
        winner: 'user-1',
        loser: 'opponent-1',
        gameOver: false,
        newState: {
          gameRunning: true,
          round: 1,
          choices: {},
          'user-1': 80,
          'opponent-1': 60,
        },
        'opponent-1': 'rock',
      })
    })

    const healthbars = document.querySelectorAll('.healthbar')
    expect(healthbars[0].style.width).toBe('60%')
    expect(healthbars[1].style.width).toBe('80%')
    expect(screen.getByRole('img', { name: 'rando choice: rock' })).toBeTruthy()
  })

  test('displays the winner and rematch controls after game over', async () => {
    jest.useFakeTimers()
    try {
      const { socket } = renderBattle()
      await act(async () => fireEvent.click(screen.getByTestId('webcam')))

      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })

      const handler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-roundoutcome'
      )[1]

      await act(async () => {
        await handler({
          tie: false,
          winner: 'user-1',
          loser: 'opponent-1',
          gameOver: true,
          newState: {
            gameRunning: false,
            round: 5,
            choices: {},
            'user-1': 0,
            'opponent-1': 0,
          },
          'opponent-1': 'rock',
        })
      })

      expect(screen.queryByText('You won!')).toBeNull()

      await act(async () => {
        jest.advanceTimersByTime(5000)
      })

      expect(screen.getByText('You won!')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'rematch' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'next user' })).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  test('requests a rematch in the current room', async () => {
    jest.useFakeTimers()
    try {
      const { socket } = renderBattle()
      await act(async () => fireEvent.click(screen.getByTestId('webcam')))
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })

      const opponentHandler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-opponentinfo'
      )[1]
      act(() =>
        opponentHandler({
          roomId: 'room-123',
          rando: { userId: 'opponent-1', name: 'Bob' },
        })
      )

      const outcomeHandler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-roundoutcome'
      )[1]
      await act(async () => {
        await outcomeHandler({
          tie: false,
          winner: 'user-1',
          loser: 'opponent-1',
          gameOver: true,
          newState: {
            gameRunning: false,
            round: 5,
            choices: {},
            'user-1': 0,
            'opponent-1': 0,
          },
          'opponent-1': 'rock',
        })
        jest.advanceTimersByTime(5000)
      })

      fireEvent.click(screen.getByRole('button', { name: 'rematch' }))
      expect(socket.emit).toHaveBeenCalledWith('randombattle-playagain', 'room-123')
    } finally {
      jest.useRealTimers()
    }
  })

  test('sends a friend request to the opponent after winning', async () => {
    jest.useFakeTimers()
    try {
      const { socket } = renderBattle()
      await act(async () => fireEvent.click(screen.getByTestId('webcam')))
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })

      const opponentHandler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-opponentinfo'
      )[1]
      await act(async () => {
        opponentHandler({
          roomId: 'room-123',
          rando: { userId: 'opponent-1', name: 'Bob' },
        })
        await Promise.resolve()
      })

      expect(axios.get).toHaveBeenCalledWith('/api/user/profiles/opponent-1', {
        headers: { 'x-auth-token': 'test-token' },
      })

      const outcomeHandler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-roundoutcome'
      )[1]
      await act(async () => {
        await outcomeHandler({
          tie: false,
          winner: 'user-1',
          loser: 'opponent-1',
          gameOver: true,
          newState: {
            gameRunning: false,
            round: 5,
            choices: {},
            'user-1': 0,
            'opponent-1': 0,
          },
          'opponent-1': 'rock',
        })
        jest.advanceTimersByTime(5000)
      })

      fireEvent.click(screen.getByRole('button', { name: 'add friend' }))

      await waitFor(() =>
        expect(axios.post).toHaveBeenCalledWith(
          '/api/user/friendships',
          { id: 'opponent-1' },
          { headers: { 'x-auth-token': 'test-token' } }
        )
      )
      await waitFor(() => expect(screen.queryByRole('button', { name: 'add friend' })).toBeNull())
    } finally {
      jest.useRealTimers()
    }
  })

  test('leaves the current room and creates a new peer for the next user', async () => {
    jest.useFakeTimers()
    try {
      const { socket } = renderBattle()
      await act(async () => fireEvent.click(screen.getByTestId('webcam')))
      await waitFor(() => expect(screen.getByRole('button', { name: "I'm ready" })).toBeTruthy())
      fireEvent.click(screen.getByRole('button', { name: "I'm ready" }))
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })

      const opponentHandler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-opponentinfo'
      )[1]
      act(() =>
        opponentHandler({
          roomId: 'room-123',
          rando: { userId: 'opponent-1', name: 'Bob' },
        })
      )

      const outcomeHandler = socket.on.mock.calls.find(
        ([event]) => event === 'randombattle-roundoutcome'
      )[1]
      await act(async () => {
        await outcomeHandler({
          tie: false,
          winner: 'user-1',
          loser: 'opponent-1',
          gameOver: true,
          newState: {
            gameRunning: false,
            round: 5,
            choices: {},
            'user-1': 0,
            'opponent-1': 0,
          },
          'opponent-1': 'rock',
        })
        jest.advanceTimersByTime(5000)
      })

      const oldPeer = globalThis.randomBattlePeers[0]
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'next user' }))
        await Promise.resolve()
      })

      expect(oldPeer.destroy).toHaveBeenCalledTimes(1)
      expect(socket.emit).toHaveBeenCalledWith('leave-randomroom', 'room-123')
      expect(globalThis.randomBattlePeers).toHaveLength(2)
      expect(screen.getByRole('button', { name: "I'm ready" })).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  test('displays incoming random battle chat messages', async () => {
    const { socket } = renderBattle()
    await act(async () => fireEvent.click(screen.getByTestId('webcam')))

    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('randombattle-message', expect.any(Function))
    )

    const handler = socket.on.mock.calls.find(([event]) => event === 'randombattle-message')[1]

    act(() => handler({ name: 'Bob', content: 'Good game!' }))

    expect(screen.getByText('Bob')).toBeTruthy()
    expect(screen.getByText(/Good game!/)).toBeTruthy()
  })

  test('removes socket listeners and leaves the room on unmount', () => {
    const { unmount, socket } = renderBattle()
    unmount()

    expect(socket.off).toHaveBeenCalledWith('randombattle-opponentinfo')
    expect(socket.off).toHaveBeenCalledWith('randombattle-roundoutcome')
    expect(socket.off).toHaveBeenCalledWith('randombattle-message')
    expect(socket.emit).toHaveBeenCalledWith('leave-randomroom', null)
  })
})
