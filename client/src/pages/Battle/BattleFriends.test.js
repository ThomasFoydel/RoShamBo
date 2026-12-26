import React, { useContext, useEffect } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import Store, { CTX } from 'context/Store'
import BattleFriends from './BattleFriends'
import { toast } from 'react-toastify'

jest.mock('axios', () => ({
  get: jest.fn(),
}))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn() },
}))
jest.mock('customHooks/useClasses', () => () => ({
  battleFriends: 'battleFriends',
  heading: 'heading',
  title: 'title',
  subtitle: 'subtitle',
  friendList: 'friendList',
  friendLink: 'friendLink',
  friend: 'friend',
  friendPic: 'friendPic',
  friendName: 'friendName',
  pagination: 'pagination',
  noFriends: 'noFriends',
}))
jest.mock('components/AppPagination/AppPagination', () => ({
  __esModule: true,
  default: ({ count, page, onChange }) => (
    <div>
      <span>{`Page ${page} of ${count}`}</span>
      <button onClick={() => onChange(page + 1)}>Next page</button>
    </div>
  ),
}))

const currentUser = { _id: 'user-1', name: 'Current Player', messages: {}, friends: [] }
const friendships = [
  {
    _id: 'friendship-1',
    sender: currentUser,
    receiver: { _id: 'user-2', name: 'Alice' },
  },
  {
    _id: 'friendship-2',
    sender: { _id: 'user-3', name: 'Bob' },
    receiver: currentUser,
  },
]

const Login = ({ loggedIn = true }) => {
  const [, dispatch] = useContext(CTX)

  useEffect(() => {
    dispatch(
      loggedIn
        ? {
            type: 'LOGIN',
            payload: { token: 'test-token', user: currentUser, remember: true },
          }
        : { type: 'AUTH_INITIALIZED' }
    )
  }, [dispatch, loggedIn])

  return null
}

const renderBattleFriends = ({ loggedIn = true } = {}) =>
  render(
    <Store>
      <MemoryRouter>
        <Login loggedIn={loggedIn} />
        <BattleFriends />
      </MemoryRouter>
    </Store>
  )

describe('BattleFriends', () => {
  beforeEach(() => {
    axios.get.mockReset()
    toast.error.mockReset()
    axios.get.mockResolvedValue({ data: { friendships } })
  })

  test('loads friends and displays the correct friend from either side of a friendship', async () => {
    renderBattleFriends()

    expect(await screen.findByText('Alice')).toBeTruthy()
    expect(screen.getByText('Bob')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'A Alice' }).getAttribute('href')).toBe(
      '/friendbattle/friendship-1'
    )
    expect(screen.getByRole('link', { name: 'B Bob' }).getAttribute('href')).toBe(
      '/friendbattle/friendship-2'
    )
    expect(axios.get).toHaveBeenCalledWith('/api/user/friendships', {
      headers: { 'x-auth-token': 'test-token' },
    })
  })

  test('shows the empty-friends message and alternative battle links', async () => {
    axios.get.mockResolvedValue({ data: { friendships: [] } })
    renderBattleFriends()

    expect(await screen.findByText("You don't have any friends yet.")).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Forum' }).getAttribute('href')).toBe('/forum')
    expect(screen.getByRole('link', { name: 'the computer' }).getAttribute('href')).toBe(
      '/battle/computer'
    )
    expect(screen.getByRole('link', { name: 'random user' }).getAttribute('href')).toBe(
      '/battle/random'
    )
  })

  test('shows an error when friends cannot be loaded', async () => {
    axios.get.mockRejectedValue({
      response: { data: { message: 'Unable to load friendships' } },
    })
    renderBattleFriends()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to load friendships'))
    expect(screen.getByText("You don't have any friends yet.")).toBeTruthy()
  })

  test('uses the fallback error message when the API response has no message', async () => {
    axios.get.mockRejectedValue({})
    renderBattleFriends()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to load friends'))
  })

  test('paginates friend lists with five friends per page', async () => {
    axios.get.mockResolvedValue({
      data: {
        friendships: Array.from({ length: 7 }, (_, index) => ({
          _id: `friendship-${index + 1}`,
          sender: currentUser,
          receiver: {
            _id: `user-${index + 2}`,
            name: `Friend ${index + 1}`,
          },
        })),
      },
    })
    renderBattleFriends()

    expect(await screen.findByText('Friend 1')).toBeTruthy()
    expect(screen.getByText('Friend 5')).toBeTruthy()
    expect(screen.queryByText('Friend 6')).toBeNull()
    expect(screen.getByText('Page 1 of 2')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))

    expect(screen.getByText('Friend 6')).toBeTruthy()
    expect(screen.getByText('Friend 7')).toBeTruthy()
    expect(screen.queryByText('Friend 1')).toBeNull()
    expect(screen.getByText('Page 2 of 2')).toBeTruthy()
  })

  test('does not request friends when the user is logged out', async () => {
    renderBattleFriends({ loggedIn: false })

    await waitFor(() => expect(axios.get).not.toHaveBeenCalled())
  })
})
