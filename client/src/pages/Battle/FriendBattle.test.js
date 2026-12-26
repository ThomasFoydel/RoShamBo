import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import axios from 'axios'
import FriendBattle from './FriendBattle'
import { toast } from 'react-toastify'

jest.mock('axios', () => ({ get: jest.fn() }))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn() },
}))
jest.mock('assets/audio/fx', () => {
  const audio = () => ({ currentTime: 0, volume: 1, play: jest.fn(), pause: jest.fn() })
  return {
    __esModule: true,
    default: {
      tie: audio(),
      win: audio(),
      lose: audio(),
      fightShort: audio(),
    },
  }
})
jest.mock('assets/audio/weapons', () => {
  const audio = () => ({ currentTime: 0, volume: 1, play: jest.fn(), pause: jest.fn() })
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
jest.mock('assets/videos/loadingblue.mp4', () => 'loadingblue.mp4')
jest.mock('react-webcam', () => {
  const React = require('react')
  return React.forwardRef(function Webcam({ onUserMedia }, ref) {
    return React.createElement(
      'button',
      {
        ref,
        onClick: () => onUserMedia(globalThis.friendBattleStream),
      },
      'Enable webcam'
    )
  })
})
jest.mock('peerjs', () => ({
  __esModule: true,
  default: class MockPeer {
    constructor() {
      globalThis.friendBattlePeerInstance = this
    }
    on(event, callback) {
      globalThis.friendBattlePeerHandlers[event] = callback
    }
    call(...args) {
      return globalThis.friendBattlePeerCall(...args)
    }
    destroy() {}
  },
}))
jest.mock('./utils', () => ({
  detect: jest.fn(),
  loadHandPoseModel: jest.fn().mockResolvedValue({}),
}))
jest.mock('./Video', () => ({ stream }) => (
  <div data-testid="opponent-video" data-stream={stream ? 'connected' : 'waiting'} />
))
jest.mock('utils/utils', () => ({ playSound: jest.fn() }))
jest.mock(
  'customHooks/useClasses',
  () => () =>
    new Proxy(
      {},
      {
        get: (_, property) => String(property),
      }
    )
)

const currentUser = { id: 'user-1', _id: 'user-1', name: 'Current Player' }
const friend = { _id: 'user-2', name: 'Alice' }

const createSocket = () => ({
  id: 'socket-1',
  on: jest.fn(),
  off: jest.fn(),
  emit: jest.fn(),
})

const renderBattle = (socket = createSocket()) =>
  render(
    <MemoryRouter initialEntries={['/friendbattle/friendship-1']}>
      <Routes>
        <Route
          path="/friendbattle/:friendshipId"
          element={<FriendBattle props={{ socketRef: { current: socket } }} />}
        />
      </Routes>
    </MemoryRouter>,
    {
      wrapper: ({ children }) => (
        <TestContext.Provider
          value={[
            {
              user: currentUser,
              auth: { token: 'test-token' },
            },
            jest.fn(),
          ]}
        >
          {children}
        </TestContext.Provider>
      ),
    }
  )

const TestContext = require('context/Store').CTX

describe('FriendBattle', () => {
  beforeEach(() => {
    axios.get.mockReset()
    toast.error.mockReset()
    globalThis.friendBattlePeerHandlers = {}
    globalThis.friendBattlePeerCall = jest.fn()
    globalThis.friendBattleVideoTrack = { kind: 'video', enabled: true, stop: jest.fn() }
    globalThis.friendBattleAudioTrack = { kind: 'audio', enabled: true, stop: jest.fn() }
    globalThis.friendBattleStream = {
      getTracks: () => [globalThis.friendBattleVideoTrack, globalThis.friendBattleAudioTrack],
      getVideoTracks: () => [globalThis.friendBattleVideoTrack],
      getAudioTracks: () => [globalThis.friendBattleAudioTrack],
    }
    axios.get.mockResolvedValue({
      data: { users: [currentUser, friend], roomId: 'friendship-1' },
    })
  })

  test('renders the friend battle interface and chat input', () => {
    renderBattle()

    expect(screen.getByText('FRIEND BATTLE')).toBeTruthy()
    expect(screen.getByPlaceholderText('message...')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enable webcam' })).toBeTruthy()
  })

  test('sends chat messages to the current friendship room', () => {
    const socket = createSocket()
    renderBattle(socket)

    const input = screen.getByPlaceholderText('message...')
    fireEvent.change(input, { target: { value: 'Good luck!' } })
    fireEvent.submit(input.closest('form'))

    expect(socket.emit).toHaveBeenCalledWith('friendbattle-message', {
      content: 'Good luck!',
      roomId: 'friendship-1',
    })
    expect(input.value).toBe('')
  })

  test('does not send an empty chat message', () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.submit(screen.getByPlaceholderText('message...').closest('form'))

    expect(socket.emit).not.toHaveBeenCalledWith('friendbattle-message', expect.anything())
  })

  test('ignores user-connected events without a peer ID', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('user-connected', expect.any(Function))
    )

    const connectedHandler = socket.on.mock.calls.find(([event]) => event === 'user-connected')[1]
    act(() => connectedHandler({ mySocketId: 'socket-alice' }))

    expect(globalThis.friendBattlePeerCall).not.toHaveBeenCalled()
  })

  test('loads the friendship and joins the room after webcam initialization', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))

    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith('/api/battles/friendship-1', {
        headers: { 'x-auth-token': 'test-token' },
      })
    })

    await waitFor(() => expect(globalThis.friendBattlePeerHandlers.open).toBeTruthy())
    globalThis.friendBattlePeerHandlers.open('peer-123')

    expect(socket.emit).toHaveBeenCalledWith('join-room', {
      token: 'test-token',
      peerId: 'peer-123',
      roomId: 'friendship-1',
      mySocketId: 'socket-1',
    })
  })

  test('ignores media controls before webcam initialization', () => {
    renderBattle()

    expect(() => fireEvent.click(screen.getByRole('button', { name: /stop/i }))).not.toThrow()
    expect(() => fireEvent.click(screen.getByRole('button', { name: /mute/i }))).not.toThrow()
  })

  test('toggles webcam and microphone tracks after webcam initialization', async () => {
    renderBattle()

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/battles/friendship-1', {
        headers: { 'x-auth-token': 'test-token' },
      })
    )

    fireEvent.click(screen.getByRole('button', { name: /stop/i }))
    expect(globalThis.friendBattleVideoTrack.enabled).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(globalThis.friendBattleVideoTrack.enabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /mute/i }))
    expect(globalThis.friendBattleAudioTrack.enabled).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: /unmute/i }))
    expect(globalThis.friendBattleAudioTrack.enabled).toBe(true)
  })

  test('handles a webcam stream without audio tracks', async () => {
    globalThis.friendBattleStream.getAudioTracks = () => []
    renderBattle()

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(axios.get).toHaveBeenCalled())

    expect(() => fireEvent.click(screen.getByRole('button', { name: /mute/i }))).not.toThrow()
  })

  test('handles disconnects and unsuccessful PeerJS connection attempts', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('user-connected', expect.any(Function))
    )

    const connectedHandler = socket.on.mock.calls.find(([event]) => event === 'user-connected')[1]
    const disconnectedHandler = socket.on.mock.calls.find(
      ([event]) => event === 'user-disconnected'
    )[1]

    act(() => connectedHandler({ userId: 'peer-alice', mySocketId: 'socket-alice' }))
    expect(globalThis.friendBattlePeerCall).toHaveBeenCalled()
    act(() => disconnectedHandler())
    expect(screen.getByTestId('opponent-video').dataset.stream).toBe('waiting')
  })

  test('displays incoming chat messages from the friendship room', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('friendbattle-message', expect.any(Function))
    )

    const messageHandler = socket.on.mock.calls.find(
      ([event]) => event === 'friendbattle-message'
    )[1]

    act(() => {
      messageHandler({ name: 'Alice', content: 'Ready when you are!' })
    })

    expect(screen.getByText('Alice', { selector: 'strong' })).toBeTruthy()
    expect(screen.getByText(/Ready when you are!/)).toBeTruthy()
  })

  test('restores health and starts weapon selection when a game resumes', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(socket.on).toHaveBeenCalledWith('game-resume', expect.any(Function)))

    const resumeHandler = socket.on.mock.calls.find(([event]) => event === 'game-resume')[1]

    act(() => {
      resumeHandler({
        gameRunning: true,
        round: 3,
        choices: {},
        'user-1': 65,
        'user-2': 80,
      })
    })

    expect(screen.getByText('choose your weapon')).toBeTruthy()
    expect(document.querySelectorAll('.healthbar')[0].style.width).toBe('80%')
    expect(document.querySelectorAll('.healthbar')[1].style.width).toBe('65%')
  })

  test('restarts weapon selection when no hand pose is detected', async () => {
    const socket = createSocket()
    const { detect } = require('./utils')
    detect.mockReset().mockResolvedValue(null)
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(socket.on).toHaveBeenCalledWith('game-resume', expect.any(Function)))

    const resumeHandler = socket.on.mock.calls.find(([event]) => event === 'game-resume')[1]
    jest.useFakeTimers()
    try {
      await act(async () => {
        await resumeHandler({
          gameRunning: true,
          round: 1,
          choices: {},
          'user-1': 100,
          'user-2': 100,
        })
      })

      for (let second = 0; second < 10; second += 1) {
        act(() => {
          jest.advanceTimersByTime(1000)
        })
        await act(async () => {
          await Promise.resolve()
          await Promise.resolve()
        })
      }

      expect(detect).toHaveBeenCalled()
      expect(socket.emit).not.toHaveBeenCalledWith('user-choice', expect.anything())
      expect(screen.getByText('choose your weapon')).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  test('emits the detected weapon choice when the countdown finishes', async () => {
    const socket = createSocket()
    const { detect } = require('./utils')
    detect.mockReset().mockResolvedValue('rock')
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(socket.on).toHaveBeenCalledWith('game-resume', expect.any(Function)))

    const resumeHandler = socket.on.mock.calls.find(([event]) => event === 'game-resume')[1]
    jest.useFakeTimers()
    try {
      await act(async () => {
        await resumeHandler({
          gameRunning: true,
          round: 1,
          choices: {},
          'user-1': 100,
          'user-2': 100,
        })
      })

      for (let second = 0; second < 10; second += 1) {
        act(() => {
          jest.advanceTimersByTime(1000)
        })
        await act(async () => {
          await Promise.resolve()
          await Promise.resolve()
        })
      }

      expect(detect).toHaveBeenCalled()
      expect(socket.emit).toHaveBeenCalledWith('user-choice', {
        roomId: 'friendship-1',
        userChoice: 'rock',
      })
    } finally {
      jest.useRealTimers()
    }
  })

  test('starts a new game and opens weapon selection after the countdown delay', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(socket.on).toHaveBeenCalledWith('game-begin', expect.any(Function)))

    const beginHandler = socket.on.mock.calls.find(([event]) => event === 'game-begin')[1]

    jest.useFakeTimers()
    try {
      act(() => {
        beginHandler()
      })

      expect(screen.queryByText('choose your weapon')).toBeNull()

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      expect(screen.getByText('choose your weapon')).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  test('starts a PeerJS call when the opponent connects', async () => {
    const socket = createSocket()
    const peerCall = {
      on: jest.fn(),
      close: jest.fn(),
      removeAllListeners: jest.fn(),
    }
    globalThis.friendBattlePeerCall.mockReturnValue(peerCall)
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('user-connected', expect.any(Function))
    )

    const connectedHandler = socket.on.mock.calls.find(([event]) => event === 'user-connected')[1]

    act(() => {
      connectedHandler({ userId: 'peer-alice', mySocketId: 'socket-alice' })
    })

    expect(globalThis.friendBattlePeerCall).toHaveBeenCalledWith(
      'peer-alice',
      globalThis.friendBattleStream,
      { metadata: 'socket-alice' }
    )
    expect(peerCall.on).toHaveBeenCalledWith('stream', expect.any(Function))
    expect(peerCall.on).toHaveBeenCalledWith('close', expect.any(Function))
  })

  test('answers incoming PeerJS calls and listens for the opponent stream', async () => {
    renderBattle()

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(globalThis.friendBattlePeerHandlers.call).toBeTruthy())

    const incomingCall = {
      answer: jest.fn(),
      on: jest.fn(),
    }

    act(() => globalThis.friendBattlePeerHandlers.call(incomingCall))

    expect(incomingCall.answer).toHaveBeenCalledWith(globalThis.friendBattleStream, {
      metadata: 'socket-1',
    })
    expect(incomingCall.on).toHaveBeenCalledWith('stream', expect.any(Function))
  })

  test('renders the incoming opponent stream and replaces the video track during weapon selection', async () => {
    const socket = createSocket()
    const blueCubeTrack = { kind: 'video' }
    const replaceTrack = jest.fn().mockResolvedValue(undefined)
    const incomingCall = {
      answer: jest.fn(),
      on: jest.fn(),
      peerConnection: {
        getSenders: () => [
          { track: { kind: 'video' }, replaceTrack },
          { track: { kind: 'audio' }, replaceTrack: jest.fn() },
        ],
      },
    }
    const captureStream = jest.fn(() => ({
      getVideoTracks: () => [blueCubeTrack],
    }))
    Object.defineProperty(HTMLVideoElement.prototype, 'captureStream', {
      configurable: true,
      value: captureStream,
    })

    renderBattle(socket)
    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(globalThis.friendBattlePeerHandlers.call).toBeTruthy())

    act(() => globalThis.friendBattlePeerHandlers.call(incomingCall))

    const streamHandler = incomingCall.on.mock.calls.find(([event]) => event === 'stream')[1]
    act(() => streamHandler({ id: 'opponent-stream' }))
    expect(screen.getByTestId('opponent-video').dataset.stream).toBe('connected')

    const resumeHandler = socket.on.mock.calls.find(([event]) => event === 'game-resume')[1]
    await act(async () => {
      await resumeHandler({
        gameRunning: true,
        round: 2,
        choices: {},
        'user-1': 90,
        'user-2': 85,
      })
    })

    expect(captureStream).toHaveBeenCalled()
    expect(replaceTrack).toHaveBeenCalledWith(blueCubeTrack)
  })

  test('cleans up the PeerJS call and opponent stream when the friend disconnects', async () => {
    const socket = createSocket()
    const peerCall = {
      on: jest.fn(),
      close: jest.fn(),
      removeAllListeners: jest.fn(),
    }
    globalThis.friendBattlePeerCall.mockReturnValue(peerCall)
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('user-connected', expect.any(Function))
    )

    const connectedHandler = socket.on.mock.calls.find(([event]) => event === 'user-connected')[1]
    const disconnectedHandler = socket.on.mock.calls.find(
      ([event]) => event === 'user-disconnected'
    )[1]

    act(() => {
      connectedHandler({ userId: 'peer-alice', mySocketId: 'socket-alice' })
    })

    const closeHandler = peerCall.on.mock.calls.find(([event]) => event === 'close')[1]
    act(() => closeHandler())

    expect(peerCall.close).toHaveBeenCalled()
    expect(peerCall.removeAllListeners).toHaveBeenCalledTimes(2)

    act(() => disconnectedHandler())
    expect(peerCall.close).toHaveBeenCalledTimes(3)
  })

  test('updates health and shows the winner after a game-ending round', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('round-outcome', expect.any(Function))
    )

    const outcomeHandler = socket.on.mock.calls.find(([event]) => event === 'round-outcome')[1]

    jest.useFakeTimers()
    try {
      await act(async () => {
        await outcomeHandler({
          winner: 'user-1',
          loser: 'user-2',
          gameOver: true,
          'user-1': 'paper',
          'user-2': 'rock',
          newState: {
            gameRunning: false,
            round: 1,
            choices: {},
            'user-1': 75,
            'user-2': 0,
          },
        })
      })

      expect(document.querySelectorAll('.healthbar')[0].style.width).toBe('0%')
      expect(document.querySelectorAll('.healthbar')[1].style.width).toBe('75%')

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      expect(screen.getByText('winner: Current Player')).toBeTruthy()

      fireEvent.click(screen.getByRole('button', { name: 'play again' }))
      expect(socket.emit).toHaveBeenCalledWith('play-again', 'friendship-1')
      expect(screen.queryByText('winner: Current Player')).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })

  test('restores the webcam track after a round when a PeerJS call is active', async () => {
    const socket = createSocket()
    const replaceTrack = jest.fn().mockResolvedValue(undefined)
    const incomingCall = {
      answer: jest.fn(),
      on: jest.fn(),
      peerConnection: {
        getSenders: () => [
          { track: { kind: 'video' }, replaceTrack },
          { track: { kind: 'audio' }, replaceTrack: jest.fn() },
        ],
      },
    }
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() => expect(globalThis.friendBattlePeerHandlers.call).toBeTruthy())
    act(() => globalThis.friendBattlePeerHandlers.call(incomingCall))

    const outcomeHandler = socket.on.mock.calls.find(([event]) => event === 'round-outcome')[1]
    await act(async () => {
      await outcomeHandler({
        winner: 'user-1',
        loser: 'user-2',
        gameOver: false,
        'user-1': 'paper',
        'user-2': 'rock',
        newState: {
          gameRunning: true,
          round: 1,
          choices: {},
          'user-1': 75,
          'user-2': 80,
        },
      })
    })

    expect(replaceTrack).toHaveBeenCalledWith(globalThis.friendBattleVideoTrack)
  })

  test('plays the losing sound when the opponent wins the game', async () => {
    const socket = createSocket()
    const { playSound } = require('utils/utils')
    const soundFx = require('assets/audio/fx').default
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('round-outcome', expect.any(Function))
    )

    const outcomeHandler = socket.on.mock.calls.find(([event]) => event === 'round-outcome')[1]
    jest.useFakeTimers()
    try {
      await act(async () => {
        await outcomeHandler({
          winner: 'user-2',
          loser: 'user-1',
          gameOver: true,
          'user-1': 'rock',
          'user-2': 'paper',
          newState: {
            gameRunning: false,
            round: 1,
            choices: {},
            'user-1': 0,
            'user-2': 75,
          },
        })
      })

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      expect(playSound).toHaveBeenCalledWith(soundFx.lose)
      expect(screen.getByText('winner: Alice')).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  test('handles a tied round and displays the tied weapon', async () => {
    const socket = createSocket()
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('round-outcome', expect.any(Function))
    )

    const outcomeHandler = socket.on.mock.calls.find(([event]) => event === 'round-outcome')[1]

    jest.useFakeTimers()
    try {
      await act(async () => {
        await outcomeHandler({ tie: true, tieWeapon: 'paper', gameOver: false })
      })

      expect(screen.getByAltText('friends choice: paper')).toBeTruthy()

      act(() => {
        jest.advanceTimersByTime(10000)
      })

      expect(screen.getByText('choose your weapon')).toBeTruthy()
    } finally {
      jest.useRealTimers()
    }
  })

  test('ignores duplicate round-outcome events before the next render', async () => {
    const socket = createSocket()
    const { playSound } = require('utils/utils')
    const soundFx = require('assets/audio/fx').default
    renderBattle(socket)

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))
    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('round-outcome', expect.any(Function))
    )

    const handler = socket.on.mock.calls.find(([event]) => event === 'round-outcome')[1]
    jest.useFakeTimers()
    try {
      await act(async () => {
        await handler({ tie: true, tieWeapon: 'paper', gameOver: false })
        await handler({ tie: true, tieWeapon: 'paper', gameOver: false })
      })

      expect(playSound).toHaveBeenCalledTimes(1)
      expect(playSound).toHaveBeenCalledWith(soundFx.tie)
    } finally {
      jest.useRealTimers()
    }
  })

  test('shows the friend-not-found message and reports API errors', async () => {
    axios.get.mockRejectedValue({
      response: { data: { message: 'Friendship unavailable' } },
    })
    renderBattle()

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))

    expect(await screen.findByText('FRIEND NOT FOUND')).toBeTruthy()
    expect(toast.error).toHaveBeenCalledWith('Friendship unavailable')
  })

  test('shows the friend-not-found message when the friendship has no opponent', async () => {
    axios.get.mockResolvedValue({
      data: { users: [currentUser], roomId: 'friendship-1' },
    })
    renderBattle()

    fireEvent.click(screen.getByRole('button', { name: 'Enable webcam' }))

    expect(await screen.findByText('FRIEND NOT FOUND')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Friend Battle Directory' }).getAttribute('href')).toBe(
      '/battle/friends'
    )
  })

  test('removes socket listeners and leaves the room on unmount', () => {
    const socket = createSocket()
    const { unmount } = renderBattle(socket)

    unmount()

    ;[
      'game-begin',
      'game-resume',
      'round-outcome',
      'user-connected',
      'user-disconnected',
      'friendbattle-message',
    ].forEach((event) => {
      expect(socket.off).toHaveBeenCalledWith(event)
    })
    expect(socket.emit).toHaveBeenCalledWith('leave-room', 'friendship-1')
  })
})
