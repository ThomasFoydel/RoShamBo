import React, { useContext, useEffect } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import Store, { CTX } from 'context/Store'
import Topic from './Topic'

jest.mock('axios', () => ({
  get: jest.fn(),
  delete: jest.fn(),
}))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}))
jest.mock('customHooks/useClasses', () => () => ({
  forum: 'forum',
  post: 'post',
  pagination: 'pagination',
}))
jest.mock('./components/Post', () => ({
  __esModule: true,
  default: ({ props }) => (
    <div>
      <h1>{props.post.title}</h1>
      <div>{props.post.content}</div>
      <div>{props.post.comments.map((comment) => comment.content).join(', ')}</div>
      <button onClick={() => props.deletePost(props.post._id)}>Request post deletion</button>
      {props.post.comments.map((comment) => (
        <button key={comment._id} onClick={() => props.deleteComment(comment._id)}>
          Delete {comment.content}
        </button>
      ))}
    </div>
  ),
}))

const post = {
  _id: 'post-1',
  title: 'Test topic',
  content: 'Topic content',
  author: { _id: 'user-2', name: 'Author' },
}
const comments = [
  { _id: 'comment-1', content: 'First comment' },
  { _id: 'comment-2', content: 'Second comment' },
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

const renderTopic = ({ loggedIn = false, returnTo = '/forum' } = {}) =>
  render(
    <Store>
      <MemoryRouter initialEntries={[{ pathname: '/forum/post-1', state: { returnTo } }]}>
        <Login loggedIn={loggedIn} />
        <Routes>
          <Route path="/forum/:postId" element={<Topic />} />
          <Route path="/forum" element={<div>Forum destination</div>} />
        </Routes>
      </MemoryRouter>
    </Store>
  )

describe('Topic', () => {
  beforeEach(() => {
    axios.get.mockReset()
    axios.delete.mockReset()
    toast.error.mockReset()
    toast.success.mockReset()
    axios.get.mockImplementation((url) =>
      Promise.resolve({
        data: url.includes('/comments?')
          ? { comments, pagination: { pages: 1, total: 2 } }
          : { post },
      })
    )
    axios.delete.mockResolvedValue({})
  })

  test('loads the topic and its comments', async () => {
    renderTopic()
    expect(await screen.findByText('Test topic')).toBeTruthy()
    expect(screen.getByText('Topic content')).toBeTruthy()
    expect(screen.getByText('First comment, Second comment')).toBeTruthy()
    expect(axios.get).toHaveBeenCalledWith('/api/forum/posts/post-1')
    expect(axios.get).toHaveBeenCalledWith('/api/forum/posts/post-1/comments?page=1&limit=20')
  })

  test('shows the back-to-topics navigation', async () => {
    renderTopic()
    fireEvent.click(await screen.findByRole('button', { name: 'Back to topics' }))
    expect(await screen.findByText('Forum destination')).toBeTruthy()
  })

  test('shows a topic loading error and returns to the previous page', async () => {
    axios.get.mockRejectedValue({
      response: { data: { message: 'Topic unavailable' } },
    })
    renderTopic({ returnTo: '/forum' })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Topic unavailable'))
    expect(await screen.findByText('Forum destination')).toBeTruthy()
  })

  test('shows a comment loading error', async () => {
    axios.get.mockImplementation((url) =>
      url.includes('/comments?')
        ? Promise.reject({ response: { data: { message: 'Comments unavailable' } } })
        : Promise.resolve({ data: { post } })
    )
    renderTopic()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Comments unavailable'))
    expect(await screen.findByText('Test topic')).toBeTruthy()
  })

  test('requests and confirms topic deletion', async () => {
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Request post deletion' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete topic' }))
    await waitFor(() =>
      expect(axios.delete).toHaveBeenCalledWith('/api/forum/posts/post-1', {
        headers: { 'x-auth-token': 'test-token' },
      })
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Topic deleted'))
    expect(await screen.findByText('Forum destination')).toBeTruthy()
  })

  test('requests and confirms comment deletion', async () => {
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Delete First comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
    await waitFor(() =>
      expect(axios.delete).toHaveBeenCalledWith('/api/forum/comments/comment-1', {
        headers: { 'x-auth-token': 'test-token' },
      })
    )
    await waitFor(() => expect(screen.getByText('Second comment')).toBeTruthy())
    expect(screen.queryByText('First comment, Second comment')).toBeNull()
  })

  test('shows an error when topic deletion fails', async () => {
    axios.delete.mockRejectedValue({
      response: { data: { message: 'Unable to delete topic' } },
    })
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Request post deletion' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete topic' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to delete topic'))
  })

  test('shows an error when comment deletion fails', async () => {
    axios.delete.mockRejectedValue({
      response: { data: { message: 'Unable to delete comment' } },
    })
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Delete First comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to delete comment'))
  })
})
