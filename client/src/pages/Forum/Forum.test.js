import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import Store, { CTX } from 'context/Store'
import React, { useContext, useEffect } from 'react'
import { act } from 'react-dom/test-utils'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { toast } from 'react-toastify'

import Forum from './Forum'

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn() }))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}))
jest.mock('customHooks/useClasses', () => () => ({
  forum: 'forum',
  topic: 'topic',
  author: 'author',
  avatar: 'avatar',
  authorName: 'author-name',
  title: 'title',
  topicLink: 'topic-link',
  pagination: 'pagination',
}))
jest.mock('./components/PostForm', () => ({
  __esModule: true,
  default: ({ props }) => (
    <button
      onClick={() =>
        props.onPostCreated({
          _id: 'new-post',
          title: 'New topic',
          author: { _id: 'user-1', name: 'Current Player' },
        })
      }
    >
      Mock post form
    </button>
  ),
}))

const posts = [
  {
    _id: 'post-1',
    title: 'First topic',
    author: { _id: 'user-2', name: 'First Author', profilePic: 'first.png' },
  },
  { _id: 'post-2', title: 'Second topic', author: { _id: 'user-3', name: 'Second Author' } },
]

const Login = ({ loggedIn = false }) => {
  const [, dispatch] = useContext(CTX)
  useEffect(() => {
    dispatch(
      loggedIn
        ? {
            type: 'LOGIN',
            payload: {
              token: 'test-token',
              user: { _id: 'user-1', name: 'Current Player', messages: {}, friends: [] },
              remember: true,
            },
          }
        : { type: 'AUTH_INITIALIZED' }
    )
  }, [dispatch, loggedIn])
  return null
}

const renderForum = ({ loggedIn = false } = {}) => {
  axios.get.mockResolvedValue({ data: { posts, pagination: { pages: 2 } } })
  return render(
    <Store>
      <MemoryRouter initialEntries={['/forum']}>
        <Login loggedIn={loggedIn} />
        <Routes>
          <Route path="/forum" element={<Forum />} />
          <Route path="/forum/:id" element={<div>Topic destination</div>} />
          <Route path="/profile/:id" element={<div>Profile destination</div>} />
        </Routes>
      </MemoryRouter>
    </Store>
  )
}

describe('Forum', () => {
  beforeEach(() => {
    axios.get.mockReset()
    toast.error.mockReset()
    toast.success.mockReset()
  })

  test('loads topics and author details', async () => {
    renderForum()
    expect(await screen.findByText('First topic')).toBeTruthy()
    expect(screen.getByText('Second topic')).toBeTruthy()
    expect(screen.getByText('First Author')).toBeTruthy()
    expect(document.querySelector('img[src="/api/images/first.png"]')).toBeTruthy()
    expect(axios.get).toHaveBeenCalledWith('/api/forum/posts?page=1&limit=20')
  })

  test('shows the post form only when logged in', async () => {
    const { rerender } = renderForum()
    expect(await screen.findByText('First topic')).toBeTruthy()
    expect(screen.queryByText('Mock post form')).toBeNull()

    rerender(
      <Store>
        <MemoryRouter initialEntries={['/forum']}>
          <Login loggedIn />
          <Routes>
            <Route path="/forum" element={<Forum />} />
          </Routes>
        </MemoryRouter>
      </Store>
    )
    expect(await screen.findByText('Mock post form')).toBeTruthy()
  })

  test('opens a topic when its card is clicked', async () => {
    renderForum()
    fireEvent.click(await screen.findByRole('link', { name: 'Open topic: First topic' }))
    expect(await screen.findByText('Topic destination')).toBeTruthy()
  })

  test('supports keyboard navigation on topic cards', async () => {
    renderForum()
    const topic = await screen.findByRole('link', { name: 'Open topic: First topic' })
    fireEvent.keyDown(topic, { key: 'Enter' })
    expect(await screen.findByText('Topic destination')).toBeTruthy()
  })

  test('author links point to their profile pages', async () => {
    renderForum()
    await screen.findByText('First Author')
    expect(screen.getByText('First Author').closest('a').getAttribute('href')).toBe(
      '/profile/user-2'
    )
  })

  test('author link clicks navigate to the profile without opening the topic', async () => {
    renderForum()
    const author = await screen.findByText('First Author')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    fireEvent.click(author)
    expect(await screen.findByText('Profile destination')).toBeTruthy()
    expect(screen.queryByText('Topic destination')).toBeNull()
  })

  test('supports Space keyboard navigation on topic cards', async () => {
    renderForum()
    const topic = await screen.findByRole('link', { name: 'Open topic: First topic' })
    fireEvent.keyDown(topic, { key: ' ' })
    expect(await screen.findByText('Topic destination')).toBeTruthy()
  })

  test('does not open a topic when a key event originates inside an author link', async () => {
    renderForum()
    const author = await screen.findByText('First Author')
    fireEvent.keyDown(author, { key: 'Enter' })
    expect(screen.queryByText('Topic destination')).toBeNull()
  })

  test('adds a newly created topic to the list', async () => {
    renderForum({ loggedIn: true })
    fireEvent.click(await screen.findByText('Mock post form'))
    expect(await screen.findByText('New topic')).toBeTruthy()
  })

  test('shows an API error when topics fail to load', async () => {
    axios.get.mockRejectedValue({
      response: { data: { message: 'Unable to fetch topics' } },
    })
    render(
      <Store>
        <MemoryRouter initialEntries={['/forum']}>
          <Login />
          <Routes>
            <Route path="/forum" element={<Forum />} />
          </Routes>
        </MemoryRouter>
      </Store>
    )
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to fetch topics'))
  })
})
