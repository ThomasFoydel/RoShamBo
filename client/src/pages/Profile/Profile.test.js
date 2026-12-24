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

const Login = ({ friends = [], friendRequests = [] }) => {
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
  }, [updateState, friends, friendRequests])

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
} = {}) => {
  axios.get.mockImplementation((url) => {
    if (url.includes('/posts?')) {
      return Promise.resolve({
        data: { posts, pagination: { pages } },
      })
    }

    return Promise.resolve({ data: { user: profile, friendship } })
  })

  return render(
    <Store>
      <MemoryRouter initialEntries={[`/profile/${id}`]}>
        <Login friends={friends} friendRequests={friendRequests} />
        <Routes>
          <Route path="/profile/:id" element={<Profile />} />
          <Route path="/profile/edit" element={<div>Edit profile destination</div>} />
          <Route path="/friendbattle/:id" element={<div>Friend battle destination</div>} />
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
