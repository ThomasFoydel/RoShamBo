import React, { useContext } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import io from 'socket.io-client'
import App from './App'
import Store, { CTX } from 'context/Store'
import { toast } from 'react-toastify'

jest.mock('axios', () => ({
  get: jest.fn(),
  defaults: {},
}))

jest.mock('socket.io-client', () => jest.fn())
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), info: jest.fn() },
  ToastContainer: () => null,
}))
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), info: jest.fn() },
  ToastContainer: () => null,
}))

const mockSocket = {
  on: jest.fn(),
  emit: jest.fn(),
  removeAllListeners: jest.fn(),
  off: jest.fn(),
  id: 'socket-1',
}

jest.mock('customHooks/useClasses', () => () => ({
  link: 'link',
  personAddIcon: 'person-add',
}))

jest.mock('components/Auth/Auth', () => () => <div>Auth component</div>)
jest.mock('components/MessageNotifications/MessageNotifications', () => () => (
  <div>Notifications component</div>
))
jest.mock('components/NavBar/NavBar', () => () => <div>Navigation</div>)

jest.mock('pages/Home/Home', () => () => <div>Home page</div>)
jest.mock('pages/Landing/Landing', () => () => <div>Landing page</div>)
jest.mock('pages/HowTo/HowTo', () => () => <div>How to page</div>)
jest.mock('pages/Profile/Profile', () => () => <div>Profile page</div>)
jest.mock('pages/EditProfile/EditProfile', () => () => <div>Edit profile page</div>)
jest.mock('pages/Battle/Battle', () => () => <div>Battle page</div>)
jest.mock('pages/Battle/BattleFriends', () => () => <div>Battle friends page</div>)
jest.mock('pages/Battle/ComputerBattle', () => () => <div>Computer battle page</div>)
jest.mock('pages/Battle/FriendBattle', () => () => <div>Friend battle page</div>)
jest.mock('pages/Battle/RandomBattle', () => () => <div>Random battle page</div>)
jest.mock('pages/Forum/Forum', () => () => <div>Forum page</div>)
jest.mock('pages/Forum/Topic', () => () => <div>Topic page</div>)
jest.mock('pages/Messages/Messages', () => () => <div>Messages page</div>)

const StateProbe = () => {
  const [state] = useContext(CTX)
  return <pre data-testid="app-state">{JSON.stringify(state)}</pre>
}

const renderApp = (path = '/') =>
  render(
    <Store>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <StateProbe />
      </MemoryRouter>
    </Store>
  )

describe('App authentication initialization', () => {
  beforeEach(() => {
    localStorage.clear()
    axios.get.mockReset()
    io.mockReset()
    io.mockReturnValue(mockSocket)
    Object.values(mockSocket).forEach((method) => method.mockClear?.())
    toast.success.mockClear()
    toast.info.mockClear()
    toast.success.mockClear()
    toast.info.mockClear()
  })

  test('initializes as logged out when no saved token exists', async () => {
    renderApp()

    expect(await screen.findByText('Landing page')).toBeTruthy()
    expect(axios.get).not.toHaveBeenCalled()
    expect(io).not.toHaveBeenCalled()
  })

  test('restores a valid saved session and connects the socket', async () => {
    localStorage.setItem('roshambo-token', 'saved-token')
    localStorage.setItem('remember', 'true')
    axios.get.mockResolvedValue({
      data: {
        token: 'saved-token',
        user: { _id: 'user-1', name: 'Player', messages: {}, friends: [] },
        friendRequests: [],
      },
    })

    renderApp()

    expect(await screen.findByText('Home page')).toBeTruthy()
    await waitFor(() => expect(io).toHaveBeenCalledTimes(1))
    expect(axios.get).toHaveBeenCalledWith('/api/auth/', {
      headers: { 'x-auth-token': 'saved-token' },
    })
    expect(io).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        transports: ['websocket', 'polling'],
        query: { token: 'saved-token' },
      })
    )
  })

  test('logs out when the saved session cannot be authenticated', async () => {
    localStorage.setItem('roshambo-token', 'expired-token')
    localStorage.setItem('remember', 'true')
    axios.get.mockRejectedValue({ response: { status: 401 } })

    renderApp()

    expect(await screen.findByText('Landing page')).toBeTruthy()
    await waitFor(() => {
      expect(localStorage.getItem('roshambo-token')).toBeNull()
      expect(localStorage.getItem('remember')).toBeNull()
    })
    expect(io).not.toHaveBeenCalled()
  })

  test('handles all socket events and updates friend state', async () => {
    localStorage.setItem('roshambo-token', 'saved-token')
    localStorage.setItem('remember', 'true')
    axios.get.mockResolvedValue({
      data: {
        token: 'saved-token',
        user: {
          _id: 'user-1',
          name: 'Player',
          messages: {},
          friends: [{ _id: 'old-friend', name: 'Old Friend' }],
        },
        friendRequests: [{ _id: 'request-1' }],
      },
    })

    renderApp()

    await screen.findByText('Home page')
    const handler = (event) => mockSocket.on.mock.calls.find(([name]) => name === event)[1]

    act(() => {
      handler('friendrequest-accepted')({ _id: 'new-friend', name: 'New Friend' })
      handler('friendship-deleted')({
        user: { _id: 'old-friend' },
        friendshipId: 'request-1',
      })
      handler('new-friendrequest')({
        user: { name: 'Incoming Player' },
        friendRequest: { _id: 'request-2' },
      })
      handler('friendbattle-request')({
        friendshipId: 'battle-1',
        challengerName: 'Challenger',
      })
    })

    await waitFor(() => {
      const state = JSON.parse(screen.getByTestId('app-state').textContent)
      expect(state.user.friends).toEqual([{ _id: 'new-friend', name: 'New Friend' }])
      expect(state.friendRequests).toEqual([{ _id: 'request-2' }])
      expect(state.lastDeletedFriendshipId).toBe('request-1')
    })

    expect(toast.success).toHaveBeenCalledWith('New Friend accepted your friend request')
    expect(toast.info).toHaveBeenCalledTimes(2)
    expect(toast.info).toHaveBeenCalledWith(expect.anything(), { icon: false })
  })

  test('cleans up socket listeners and disconnects the room on unmount', async () => {
    localStorage.setItem('roshambo-token', 'saved-token')
    localStorage.setItem('remember', 'true')
    axios.get.mockResolvedValue({
      data: {
        token: 'saved-token',
        user: { _id: 'user-1', name: 'Player', messages: {}, friends: [] },
        friendRequests: [],
      },
    })

    const { unmount } = renderApp()
    await screen.findByText('Home page')

    unmount()

    expect(mockSocket.removeAllListeners).toHaveBeenCalled()
    expect(mockSocket.off).toHaveBeenCalledWith('chat-message-notification')
    expect(mockSocket.off).toHaveBeenCalledWith()
    expect(mockSocket.emit).toHaveBeenCalledWith('disconnect-room', 'socket-1')
  })

  test('handles all socket events and updates friend state', async () => {
    localStorage.setItem('roshambo-token', 'saved-token')
    localStorage.setItem('remember', 'true')
    axios.get.mockResolvedValue({
      data: {
        token: 'saved-token',
        user: {
          _id: 'user-1',
          name: 'Player',
          messages: {},
          friends: [{ _id: 'old-friend', name: 'Old Friend' }],
        },
        friendRequests: [{ _id: 'request-1' }],
      },
    })

    renderApp()

    await screen.findByText('Home page')
    const handler = (event) => mockSocket.on.mock.calls.find(([name]) => name === event)[1]

    act(() => {
      handler('friendrequest-accepted')({ _id: 'new-friend', name: 'New Friend' })
      handler('friendship-deleted')({
        user: { _id: 'old-friend' },
        friendshipId: 'request-1',
      })
      handler('new-friendrequest')({
        user: { name: 'Incoming Player' },
        friendRequest: { _id: 'request-2' },
      })
      handler('friendbattle-request')({
        friendshipId: 'battle-1',
        challengerName: 'Challenger',
      })
    })

    await waitFor(() => {
      const state = JSON.parse(screen.getByTestId('app-state').textContent)
      expect(state.user.friends).toEqual([{ _id: 'new-friend', name: 'New Friend' }])
      expect(state.friendRequests).toEqual([{ _id: 'request-2' }])
      expect(state.lastDeletedFriendshipId).toBe('request-1')
    })

    expect(toast.success).toHaveBeenCalledWith('New Friend accepted your friend request')
    expect(toast.info).toHaveBeenCalledTimes(2)
    expect(toast.info).toHaveBeenCalledWith(expect.anything(), { icon: false })
  })

  test('cleans up socket listeners and disconnects the room on unmount', async () => {
    localStorage.setItem('roshambo-token', 'saved-token')
    localStorage.setItem('remember', 'true')
    axios.get.mockResolvedValue({
      data: {
        token: 'saved-token',
        user: { _id: 'user-1', name: 'Player', messages: {}, friends: [] },
        friendRequests: [],
      },
    })

    const { unmount } = renderApp()
    await screen.findByText('Home page')

    unmount()

    expect(mockSocket.removeAllListeners).toHaveBeenCalled()
    expect(mockSocket.off).toHaveBeenCalledWith('chat-message-notification')
    expect(mockSocket.off).toHaveBeenCalledWith()
    expect(mockSocket.emit).toHaveBeenCalledWith('disconnect-room', 'socket-1')
  })
})
