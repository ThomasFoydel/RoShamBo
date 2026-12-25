import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
jest.mock('react-webcam', () => ({ onUserMedia }) => (
  <button onClick={() => onUserMedia(globalThis.friendBattleStream)}>Enable webcam</button>
))
jest.mock('peerjs', () => ({
  __esModule: true,
  default: class MockPeer {
    on(event, callback) {
      globalThis.friendBattlePeerHandlers[event] = callback
    }
    destroy() {}
  },
}))
jest.mock('./utils', () => ({
  detect: jest.fn(),
  loadHandPoseModel: jest.fn().mockResolvedValue({}),
}))
jest.mock('./Video', () => () => <div data-testid="opponent-video" />)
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
    globalThis.friendBattleStream = {
      getTracks: () => [],
      getVideoTracks: () => [],
      getAudioTracks: () => [],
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
