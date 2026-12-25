import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CTX } from 'context/Store'
import RandomBattle from './RandomBattle'
import { loadHandPoseModel } from './utils'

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
  return function Webcam({ onUserMedia }) {
    return React.createElement(
      'button',
      { 'data-testid': 'webcam', onClick: () => onUserMedia(globalThis.randomBattleStream) },
      'webcam'
    )
  }
})
jest.mock('peerjs', () => ({
  __esModule: true,
  default: class MockPeer {
    on(event, callback) {
      globalThis.randomBattlePeerHandlers[event] = callback
    }
    destroy() {}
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
    globalThis.randomBattlePeerHandlers = {}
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

    fireEvent.click(screen.getByTestId('webcam'))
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
    fireEvent.click(screen.getByTestId('webcam'))
    await waitFor(() => expect(screen.getByRole('button', { name: "I'm ready" })).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: "I'm ready" }))
    expect(globalThis.randomBattlePeerHandlers.open).toBeTruthy()

    act(() => globalThis.randomBattlePeerHandlers.open('peer-123'))
    expect(socket.emit).toHaveBeenCalledWith('join-random-pool', { peerId: 'peer-123' })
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
