import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import { toast } from 'react-toastify'
import PostForm from './PostForm'

jest.mock('axios', () => ({ post: jest.fn() }))
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}))
jest.mock('customHooks/useClasses', () => () => ({
  container: 'container',
  header: 'header',
  form: 'form',
  input: 'input',
  footer: 'footer',
  counter: 'counter',
  submit: 'submit',
}))

describe('PostForm', () => {
  const onPostCreated = jest.fn()

  beforeEach(() => {
    axios.post.mockReset()
    toast.error.mockReset()
    toast.success.mockReset()
    onPostCreated.mockReset()
  })

  const renderForm = () => render(<PostForm props={{ onPostCreated, token: 'test-token' }} />)

  const openForm = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Create a topic' }))
    await waitFor(() => expect(document.querySelector('#title')).not.toBeNull())
  }

  const fillForm = (title = 'Test topic', content = 'Test content') => {
    fireEvent.change(document.querySelector('#title'), {
      target: { value: title },
    })
    fireEvent.change(document.querySelector('#content'), {
      target: { value: content },
    })
  }

  test('starts collapsed and expands when the header is clicked', async () => {
    renderForm()
    expect(screen.queryByLabelText('Topic title')).toBeNull()

    await openForm()
    expect(document.querySelector('#title')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close topic form' })).toBeTruthy()
  })

  test('toggles the form with Enter and Space keys', async () => {
    renderForm()
    const header = screen.getByRole('button', { name: /Start a discussion/i })

    fireEvent.keyDown(header, { key: 'Enter' })
    await waitFor(() => expect(document.querySelector('#title')).not.toBeNull())
    expect(document.querySelector('#title')).toBeTruthy()

    fireEvent.keyDown(header, { key: ' ' })
    expect(screen.queryByLabelText('Topic title')).toBeNull()
  })

  test('updates character counters and disables submission for blank fields', async () => {
    renderForm()
    await openForm()

    expect(screen.getByRole('button', { name: 'Create topic' }).disabled).toBe(true)
    fillForm('Test', 'Some content')

    expect(screen.getByText('Title: 4/19 · Content: 12/999')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create topic' }).disabled).toBe(false)
  })

  test('rejects a title that is 20 characters or longer', async () => {
    renderForm()
    await openForm()
    fillForm('a'.repeat(20), 'Valid content')

    fireEvent.submit(screen.getByRole('button', { name: 'Create topic' }).closest('form'))

    expect(toast.error).toHaveBeenCalledWith('Title must be fewer than 20 characters')
    expect(axios.post).not.toHaveBeenCalled()
  })

  test('rejects content that is 1000 characters or longer', async () => {
    renderForm()
    await openForm()
    fillForm('Valid title', 'a'.repeat(1000))

    fireEvent.submit(screen.getByRole('button', { name: 'Create topic' }).closest('form'))

    expect(toast.error).toHaveBeenCalledWith('Post content must be fewer than 1000 characters')
    expect(axios.post).not.toHaveBeenCalled()
  })

  test('creates a topic, resets the form, and collapses on success', async () => {
    const post = { _id: 'post-1', title: 'Test topic', content: 'Test content' }
    axios.post.mockResolvedValue({ data: { post } })
    renderForm()
    await openForm()
    fillForm('  Test topic  ', '  Test content  ')

    fireEvent.click(screen.getByRole('button', { name: 'Create topic' }))

    await waitFor(() => expect(onPostCreated).toHaveBeenCalledWith(post))
    expect(axios.post).toHaveBeenCalledWith(
      '/api/forum/posts',
      { title: 'Test topic', content: 'Test content' },
      { headers: { 'x-auth-token': 'test-token' } }
    )
    expect(toast.success).toHaveBeenCalledWith('Topic created')
    await waitFor(() => expect(screen.queryByLabelText('Topic title')).toBeNull())
  })

  test('shows the API error when topic creation fails', async () => {
    axios.post.mockRejectedValue({
      response: { data: { message: 'Topic rejected' } },
    })
    renderForm()
    await openForm()
    fillForm()

    fireEvent.click(screen.getByRole('button', { name: 'Create topic' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Topic rejected'))
  })

  test('shows a fallback error when the API provides no message', async () => {
    axios.post.mockRejectedValue({})
    renderForm()
    await openForm()
    fillForm()

    fireEvent.click(screen.getByRole('button', { name: 'Create topic' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to create topic'))
  })
})
