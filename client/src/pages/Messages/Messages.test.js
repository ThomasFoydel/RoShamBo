import React, { useContext } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Store, { CTX } from 'context/Store'
import Messages from './Messages'

jest.mock('customHooks/useClasses', () => () => ({
  messages: 'messages',
  friendList: 'friend-list',
  chatColumn: 'chat-column',
  noFriends: 'no-friends',
}))

jest.mock('./components/Friend', () => ({ props }) => (
  <button onClick={() => props.handleSelectFriend(props.friend._id)}>{props.friend.name}</button>
))

jest.mock('./components/MessageBox', () => ({ props }) => (
  <div data-testid="message-box">
    {props.currentThread || 'no-thread'}
    <span>{props.token}</span>
    <span>{props.userId}</span>
    <span>{props.socket ? 'socket-connected' : 'no-socket'}</span>
  </div>
))

jest.mock('./components/ChatBox', () => ({ props }) => (
  <div data-testid="chat-box">{props.currentThread}</div>
))

const StateSeeder = ({ friends }) => {
  const [, updateState] = useContext(CTX)

  React.useEffect(() => {
    updateState({
      type: 'LOGIN',
      payload: {
        token: 'test-token',
        remember: false,
        friendRequests: [],
        user: {
          _id: 'user-1',
          name: 'Player',
          displayEmail: 'player@example.com',
          messages: {},
          friends,
        },
      },
    })
  }, [friends, updateState])

  return null
}

const renderMessages = (friends = [{ _id: 'friend-1', name: 'Alice' }]) => {
  const socket = { id: 'socket-1' }

  return render(
    <Store>
      <MemoryRouter>
        <StateSeeder friends={friends} />
        <Messages props={{ socketRef: { current: socket } }} />
      </MemoryRouter>
    </Store>
  )
}

describe('Messages', () => {
  test('renders friends and passes the current user context to MessageBox', () => {
    renderMessages()

    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByTestId('message-box').textContent).toContain('no-thread')
    expect(screen.getByTestId('message-box').textContent).toContain('socket-connected')
    expect(screen.getByTestId('message-box').textContent).toContain('test-token')
    expect(screen.getByTestId('message-box').textContent).toContain('user-1')
    expect(screen.queryByTestId('chat-box')).toBeNull()
  })

  test('opens a chat when a friend is selected', () => {
    renderMessages()

    fireEvent.click(screen.getByText('Alice'))

    expect(screen.getByTestId('chat-box').textContent).toBe('friend-1')
    expect(screen.getByTestId('message-box').textContent).toContain('friend-1')
  })

  test('closes the current chat when the selected friend is selected again', () => {
    renderMessages()

    fireEvent.click(screen.getByText('Alice'))
    expect(screen.getByTestId('chat-box')).toBeTruthy()

    fireEvent.click(screen.getByText('Alice'))

    expect(screen.queryByTestId('chat-box')).toBeNull()
    expect(screen.getByTestId('message-box').textContent).toContain('no-thread')
  })

  test('shows the empty-friends message and navigation links', () => {
    renderMessages([])

    expect(screen.getByText('No friends yet!')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'forum' }).getAttribute('href')).toBe('/forum')
    expect(screen.getByRole('link', { name: 'battling random people' }).getAttribute('href')).toBe(
      '/battle/random'
    )
  })
})
