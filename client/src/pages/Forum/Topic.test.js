import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import Store, { CTX } from 'context/Store'
import React, { useContext, useEffect } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { toast } from 'react-toastify'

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
      <button
        onClick={() =>
          props.setComments((current) => [
            ...current,
            { _id: 'new-comment', content: 'New comment' },
          ])
        }
      >
        Add mocked comment
      </button>
      <button
        onClick={() =>
          props.setComments([
            ...props.post.comments,
            { _id: 'direct-comment', content: 'Direct comment' },
          ])
        }
      >
        Set comments directly
      </button>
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

const renderTopic = ({ loggedIn = false, returnTo = '/forum', omitReturnTo = false } = {}) =>
  render(
    <Store>
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/forum/post-1',
            ...(omitReturnTo ? {} : { state: { returnTo } }),
          },
        ]}
      >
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

  test('appends a newly created comment', async () => {
    renderTopic()
    expect(await screen.findByText('First comment, Second comment')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add mocked comment' }))
    expect(await screen.findByText('First comment, Second comment, New comment')).toBeTruthy()
  })

  test('accepts a direct comments array update', async () => {
    renderTopic()
    expect(await screen.findByText('First comment, Second comment')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Set comments directly' }))
    expect(await screen.findByText('First comment, Second comment, Direct comment')).toBeTruthy()
  })

  test('closes the topic deletion confirmation without deleting', async () => {
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Request post deletion' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete topic' })).toBeNull())
    expect(axios.delete).not.toHaveBeenCalled()
  })

  test('shows the back-to-topics navigation', async () => {
    renderTopic()
    fireEvent.click(await screen.findByRole('button', { name: 'Back to topics' }))
    expect(await screen.findByText('Forum destination')).toBeTruthy()
  })

  test('uses the forum fallback when topic loading fails without return navigation state', async () => {
    axios.get.mockRejectedValue({ response: { data: { message: 'Topic unavailable' } } })
    renderTopic({ omitReturnTo: true })

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Topic unavailable'))
    expect(await screen.findByText('Forum destination')).toBeTruthy()
  })

  test('uses default values when the comments response omits comments and pagination', async () => {
    axios.get.mockImplementation((url) =>
      url.includes('/comments?')
        ? Promise.resolve({ data: {} })
        : Promise.resolve({ data: { post } })
    )
    renderTopic()

    expect(await screen.findByText('Test topic')).toBeTruthy()
    expect(screen.queryByText('First comment, Second comment')).toBeNull()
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

  test('keeps comment totals and page count at zero and one after deletion', async () => {
    axios.get.mockImplementation((url) =>
      url.includes('/comments?')
        ? Promise.resolve({ data: { comments: [], pagination: { pages: 0, total: 0 } } })
        : Promise.resolve({ data: { post } })
    )
    renderTopic({ loggedIn: true })
    expect(await screen.findByText('Test topic')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Set comments directly' }))
    expect(await screen.findByText('Direct comment')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Direct comment' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
      await Promise.resolve()
    })

    expect(axios.delete).toHaveBeenCalledWith('/api/forum/comments/direct-comment', {
      headers: { 'x-auth-token': 'test-token' },
    })
    await waitFor(() => expect(screen.queryByText('Direct comment')).toBeNull())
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

  test('returns to the previous page when deleting its last comment', async () => {
    const secondPageComments = [{ _id: 'comment-21', content: 'Last page comment' }]
    axios.get.mockImplementation((url) => {
      if (url.includes('/comments?page=2')) {
        return Promise.resolve({
          data: { comments: secondPageComments, pagination: { pages: 2, total: 21 } },
        })
      }
      if (url.includes('/comments?')) {
        return Promise.resolve({ data: { comments, pagination: { pages: 2, total: 21 } } })
      }
      return Promise.resolve({ data: { post } })
    })

    renderTopic({ loggedIn: true })
    expect(await screen.findByText('First comment, Second comment')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }))
    expect(await screen.findByText('Last page comment')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Last page comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))

    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/forum/posts/post-1/comments?page=1&limit=20')
    )
    expect(await screen.findByText('First comment, Second comment')).toBeTruthy()
  })

  test('uses the fallback message when topic loading fails without a response message', async () => {
    axios.get.mockRejectedValue({})
    renderTopic()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to load topic'))
    expect(await screen.findByText('Forum destination')).toBeTruthy()
  })

  test('uses the fallback message when comment loading fails without a response message', async () => {
    axios.get.mockImplementation((url) =>
      url.includes('/comments?') ? Promise.reject({}) : Promise.resolve({ data: { post } })
    )
    renderTopic()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to load comments'))
    expect(await screen.findByText('Test topic')).toBeTruthy()
  })

  test('uses the fallback message when topic deletion fails without a response message', async () => {
    axios.delete.mockRejectedValue({})
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Request post deletion' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete topic' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to delete topic'))
  })

  test('uses the fallback message when comment deletion fails without a response message', async () => {
    axios.delete.mockRejectedValue({})
    renderTopic({ loggedIn: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Delete First comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to delete comment'))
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
