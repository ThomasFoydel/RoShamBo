import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import { toast } from 'react-toastify'
import CommentForm from './CommentForm'

jest.mock('axios', () => ({ post: jest.fn() }))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn() },
}))
jest.mock('customHooks/useClasses', () => () => ({
  form: 'form',
  input: 'input',
  footer: 'footer',
  counter: 'counter',
  button: 'button',
}))

describe('CommentForm', () => {
  const setComments = jest.fn()

  beforeEach(() => {
    axios.post.mockReset()
    toast.error.mockReset()
    setComments.mockReset()
  })

  const renderForm = () =>
    render(<CommentForm props={{ postId: 'post-1', setComments, token: 'test-token' }} />)

  test('starts with an empty input and disabled submit button', () => {
    renderForm()
    expect(screen.getByText('0/100 characters')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Post comment' }).disabled).toBe(true)
  })

  test('submits a trimmed comment and appends the returned comment', async () => {
    const comment = { _id: 'comment-1', content: 'Hello forum' }
    axios.post.mockResolvedValue({ data: { comment } })
    renderForm()

    fireEvent.change(screen.getByPlaceholderText('Write something...'), {
      target: { value: '  Hello forum  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        '/api/forum/comments',
        { content: 'Hello forum', postId: 'post-1' },
        { headers: { 'x-auth-token': 'test-token' } }
      )
    )
    await waitFor(() => expect(setComments).toHaveBeenCalledWith(expect.any(Function)))
    const updateComments = setComments.mock.calls[0][0]
    expect(updateComments([{ _id: 'existing', content: 'Existing' }])).toEqual([
      { _id: 'existing', content: 'Existing' },
      comment,
    ])
    expect(screen.getByPlaceholderText('Write something...').value).toBe('')
    expect(screen.getByText('0/100 characters')).toBeTruthy()
  })

  test('limits input to 100 characters', () => {
    renderForm()
    const input = screen.getByPlaceholderText('Write something...')
    fireEvent.change(input, { target: { value: 'a'.repeat(110) } })

    expect(input.value).toHaveLength(100)
    expect(screen.getByText('100/100 characters')).toBeTruthy()
  })

  test('does not submit whitespace-only input', () => {
    renderForm()
    fireEvent.change(screen.getByPlaceholderText('Write something...'), {
      target: { value: '   ' },
    })

    expect(screen.getByRole('button', { name: 'Post comment' }).disabled).toBe(true)
    expect(axios.post).not.toHaveBeenCalled()
  })

  test('shows the API error when comment submission fails', async () => {
    axios.post.mockRejectedValue({
      response: { data: { message: 'Comment rejected' } },
    })
    renderForm()

    fireEvent.change(screen.getByPlaceholderText('Write something...'), {
      target: { value: 'Hello forum' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Comment rejected'))
  })

  test('shows a fallback error when the API provides no message', async () => {
    axios.post.mockRejectedValue({})
    renderForm()

    fireEvent.change(screen.getByPlaceholderText('Write something...'), {
      target: { value: 'Hello forum' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to add comment'))
  })

  test('ignores a direct form submission with empty content', () => {
    const { container } = renderForm()

    fireEvent.submit(container.querySelector('form'))

    expect(axios.post).not.toHaveBeenCalled()
  })

  test('ignores duplicate submissions while the request is pending', async () => {
    let resolvePost
    axios.post.mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve
      })
    )
    const { container } = renderForm()

    fireEvent.change(screen.getByPlaceholderText('Write something...'), {
      target: { value: 'Hello forum' },
    })
    fireEvent.submit(container.querySelector('form'))
    fireEvent.submit(container.querySelector('form'))

    expect(axios.post).toHaveBeenCalledTimes(1)

    resolvePost({ data: { comment: { _id: 'comment-1', content: 'Hello forum' } } })
    await waitFor(() => expect(setComments).toHaveBeenCalledTimes(1))
  })
})
