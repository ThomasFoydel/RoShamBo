import React, { useContext, useEffect } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import Store, { CTX } from 'context/Store'
import Profile from './Profile'

jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
  delete: jest.fn(),
}))

jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}))

jest.mock('customHooks/useClasses', () => () => ({
  profilePage: 'profile-page',
  background: 'background',
  card: 'card',
  avatarContainer: 'avatar-container',
  profilePic: 'profile-pic',
  exp: 'exp',
  infoSection: 'info-section',
  username: 'username',
  email: 'email',
  bio: 'bio',
  editLink: 'edit-link',
  battleButton: 'battle-button',
  requestButton: 'request-button',
  topics: 'topics',
  topic: 'topic',
  topicLink: 'topic-link',
  emptyTopicLink: 'empty-topic-link',
  topicContent: 'topic-content',
  topicPagination: 'topic-pagination',
}))

jest.mock('components/ConfirmationDialog', () => ({
  __esModule: true,
  default: ({ open, title, message, confirmText, onConfirm, onClose }) =>
    open ? (
      <div role="dialog">
        <h2>{title}</h2>
        <p>{message}</p>
        <button onClick={onClose}>Cancel</button>
        <button onClick={onConfirm}>{confirmText}</button>
      </div>
    ) : null,
}))

const currentUser = {
  _id: 'user-1',
  name: 'Current Player',
  displayEmail: 'current@example.com',
  messages: {},
  friends: [],
}

const profileUser = {
  _id: 'user-2',
  name: 'Profile Player',
  displayEmail: 'profile@example.com',
  bio: 'Profile bio',
  profilePic: 'profile.png',
  exp: 50,
}

const Login = ({ friends = [], friendRequests = [], deletedFriendshipId = null }) => {
  const [, updateState] = useContext(CTX)

  useEffect(() => {
    updateState({
      type: 'LOGIN',
      payload: {
        token: 'test-token',
        user: { ...currentUser, friends },
        friendRequests,
        remember: true,
      },
    })
    if (deletedFriendshipId) {
      updateState({
        type: 'FRIENDSHIP_DELETED',
        payload: { friendshipId: deletedFriendshipId, userId: 'user-2' },
      })
    }
  }, [updateState, friends, friendRequests, deletedFriendshipId])

  return null
}

const renderProfile = ({
  id = 'user-2',
  friends = [],
  friendRequests = [],
  profile = profileUser,
  friendship = null,
  posts = [],
  pages = 1,
  getImplementation,
  deletedFriendshipId = null,
} = {}) => {
  axios.get.mockImplementation(
    getImplementation ||
      ((url) => {
        if (url.includes('/posts?')) {
          return Promise.resolve({
            data: { posts, pagination: { pages } },
          })
        }

        return Promise.resolve({ data: { user: profile, friendship } })
      })
  )

  return render(
    <Store>
      <MemoryRouter initialEntries={[`/profile/${id}`]}>
        <Login
          friends={friends}
          friendRequests={friendRequests}
          deletedFriendshipId={deletedFriendshipId}
        />
        <Routes>
          <Route path="/profile/:id" element={<Profile />} />
          <Route path="/profile/edit" element={<div>Edit profile destination</div>} />
          <Route path="/friendbattle/:id" element={<div>Friend battle destination</div>} />
          <Route path="/forum/:id" element={<div>Forum topic destination</div>} />
        </Routes>
      </MemoryRouter>
    </Store>
  )
}

const finishProfileLoading = async () => {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    jest.advanceTimersByTime(1200)
    await Promise.resolve()
  })
}

describe('Profile', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    axios.get.mockReset()
    axios.post.mockReset()
    axios.delete.mockReset()
    toast.error.mockReset()
    toast.success.mockReset()
  })

  afterEach(() => {
    jest.runOnlyPendingTimers()
    jest.useRealTimers()
  })

  test('loads profile details, experience rank, and forum topics', async () => {
    renderProfile({
      posts: [
        { _id: 'post-1', title: 'First forum topic' },
        { _id: 'post-2', title: 'Second forum topic' },
      ],
      pages: 1,
    })

    expect(screen.getByText('loading')).toBeTruthy()
    await finishProfileLoading()

    expect(screen.getByText('Profile Player')).toBeTruthy()
    expect(screen.getByText('profile@example.com')).toBeTruthy()
    expect(screen.getByText('Profile bio')).toBeTruthy()
    expect(screen.getByText('exp: 50')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Profile Player' }).getAttribute('src')).toBe(
      '/api/images/profile.png'
    )
    expect(screen.getByText('First forum topic')).toBeTruthy()
    expect(screen.getByText('Second forum topic')).toBeTruthy()
    expect(axios.get).toHaveBeenCalledWith('/api/user/profiles/user-2', {
      headers: { userId: 'user-1' },
    })
    expect(axios.get).toHaveBeenCalledWith('/api/user/profiles/user-2/posts?page=1&limit=20')
  })

  test('navigates to a forum topic when its card is clicked', async () => {
    const originalLocation = window.location
    const assign = jest.fn()

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, assign },
    })

    try {
      renderProfile({ posts: [{ _id: 'post-1', title: 'First forum topic' }] })
      await finishProfileLoading()

      fireEvent.click(screen.getByText('First forum topic'))
      expect(assign).toHaveBeenCalledWith('/forum/post-1')
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      })
    }
  })

  test('shows the empty forum state and edit link on the current user profile', async () => {
    renderProfile({ id: 'user-1', profile: { ...currentUser, exp: 10 } })
    await finishProfileLoading()

    expect(screen.getByText('No forum topics yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Visit the forum' }).getAttribute('href')).toBe(
      '/forum'
    )
    expect(screen.getByText('exp: 10')).toBeTruthy()
    fireEvent.click(screen.getByText('edit profile'))
    expect(screen.getByText('Edit profile destination')).toBeTruthy()
  })

  test('shows an error when the profile cannot be loaded', async () => {
    renderProfile({
      getImplementation: (url) =>
        url.includes('/posts?')
          ? Promise.resolve({ data: { posts: [], pagination: { pages: 1 } } })
          : Promise.reject(new Error('Profile not found')),
    })
    await finishProfileLoading()

    expect(toast.error).toHaveBeenCalledWith('No user found')
  })

  test('shows an error when forum topics cannot be loaded', async () => {
    renderProfile({
      getImplementation: (url) =>
        url.includes('/posts?')
          ? Promise.reject({ response: { data: { message: 'Unable to load topics' } } })
          : Promise.resolve({ data: { user: profileUser, friendship: null } }),
    })
    await finishProfileLoading()

    expect(toast.error).toHaveBeenCalledWith('Unable to load topics')
  })

  test('sends a friend request after confirmation', async () => {
    axios.post.mockResolvedValue({
      data: { newFriendRequest: { _id: 'friendship-1', status: 'pending', sender: 'user-1' } },
    })

    renderProfile()
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Add Friend' }))
    expect(screen.getByRole('dialog').textContent).toContain('Send friend request?')
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        '/api/user/friendships/',
        { id: 'user-2' },
        { headers: { 'x-auth-token': 'test-token' } }
      )
    )
    expect(await screen.findByRole('button', { name: 'Cancel Request' })).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Friend request sent')
  })

  test('adds an immediately accepted friend from a friend request response', async () => {
    axios.post.mockResolvedValue({
      data: {
        newFriend: { _id: 'user-2', name: 'Profile Player' },
        friendship: { _id: 'friendship-accepted', status: 'accepted' },
      },
    })

    renderProfile()
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Add Friend' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Friend request accepted'))
    expect(await screen.findByRole('link', { name: /BATTLE PROFILE PLAYER/i })).toBeTruthy()
  })

  test.each([200, 500, 1000, 5000, 6000])(
    'renders the experience rank for %i experience points',
    async (exp) => {
      renderProfile({ profile: { ...profileUser, exp } })
      await finishProfileLoading()
      expect(screen.getByText(`exp: ${exp}`)).toBeTruthy()
    }
  )

  test('clears a friendship deleted elsewhere in the app', async () => {
    renderProfile({
      friendship: { _id: 'friendship-deleted', status: 'accepted' },
      deletedFriendshipId: 'friendship-deleted',
    })
    await finishProfileLoading()
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
    expect(screen.queryByRole('link', { name: /BATTLE PROFILE PLAYER/i })).toBeNull()
  })

  test('accepts an incoming friend request', async () => {
    axios.post.mockResolvedValue({
      data: {
        friendship: { _id: 'friendship-2', status: 'accepted' },
        newFriend: { _id: 'user-2', name: 'Profile Player' },
      },
    })

    const incoming = {
      _id: 'friendship-2',
      sender: 'user-2',
      receiver: 'user-1',
      status: 'pending',
    }

    renderProfile({ friendRequests: [incoming] })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Accept Request' }))
    fireEvent.click(screen.getByRole('button', { name: 'Accept request' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        '/api/user/friendships/',
        { id: 'user-2' },
        { headers: { 'x-auth-token': 'test-token' } }
      )
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Friend request accepted'))
  })

  test('shows an error when sending a friend request fails', async () => {
    axios.post.mockRejectedValue({
      response: { data: { message: 'Unable to send this request' } },
    })

    renderProfile()
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Add Friend' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to send this request'))
  })

  test('shows an error when accepting a friend request fails', async () => {
    axios.post.mockRejectedValue({
      response: { data: { message: 'Unable to accept this request' } },
    })

    renderProfile({
      friendRequests: [
        {
          _id: 'friendship-2',
          sender: 'user-2',
          receiver: 'user-1',
          status: 'pending',
        },
      ],
    })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Accept Request' }))
    fireEvent.click(screen.getByRole('button', { name: 'Accept request' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to accept this request'))
  })

  test('closes a friend request confirmation without sending it', async () => {
    renderProfile()
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Add Friend' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(axios.post).not.toHaveBeenCalled()
  })

  test('removes an accepted friend after confirmation', async () => {
    axios.delete.mockResolvedValue({ data: { friendId: 'user-2' } })

    renderProfile({
      friends: [{ _id: 'user-2', name: 'Profile Player' }],
      friendship: { _id: 'friendship-3', status: 'accepted' },
    })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove friend' }))

    await waitFor(() =>
      expect(axios.delete).toHaveBeenCalledWith('/api/user/friendships/user-2', {
        headers: { 'x-auth-token': 'test-token' },
      })
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Friendship deleted'))
  })

  test('cancels an outgoing friend request after confirmation', async () => {
    axios.delete.mockResolvedValue({ data: {} })

    renderProfile({
      friendship: {
        _id: 'friendship-4',
        status: 'pending',
        sender: 'user-1',
        receiver: 'user-2',
      },
    })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Request' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))

    await waitFor(() =>
      expect(axios.delete).toHaveBeenCalledWith('/api/user/friendships/user-2', {
        headers: { 'x-auth-token': 'test-token' },
      })
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Friend request cancelled'))
  })

  test('shows an error when removing a friend fails', async () => {
    axios.delete.mockRejectedValue({
      response: { data: { message: 'Unable to remove this friendship' } },
    })

    renderProfile({
      friends: [{ _id: 'user-2', name: 'Profile Player' }],
      friendship: { _id: 'friendship-3', status: 'accepted' },
    })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove friend' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Unable to remove this friendship')
    )
  })

  test('shows an error when cancelling a friend request fails', async () => {
    axios.delete.mockRejectedValue({
      response: { data: { message: 'Unable to cancel this request' } },
    })

    renderProfile({
      friendship: {
        _id: 'friendship-4',
        status: 'pending',
        sender: 'user-1',
        receiver: 'user-2',
      },
    })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Request' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to cancel this request'))
  })

  test('shows the battle link and removes an accepted friend after confirmation', async () => {
    axios.delete.mockResolvedValue({ data: { friendId: 'user-2' } })

    renderProfile({
      friends: [{ _id: 'user-2', name: 'Profile Player' }],
      friendship: { _id: 'friendship-3', status: 'accepted' },
    })
    await finishProfileLoading()

    fireEvent.click(screen.getByRole('link', { name: /BATTLE PROFILE PLAYER/i }))
    expect(screen.getByText('Friend battle destination')).toBeTruthy()
  })
})
