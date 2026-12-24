import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import { toast } from 'react-toastify'
import ChatBox from './ChatBox'

jest.mock('axios', () => ({ post: jest.fn() }))
jest.mock('react-toastify', () => ({ toast: { error: jest.fn() } }))
jest.mock('customHooks/useClasses', () => () => ({
  chatbox: 'chatbox',
  input: 'input',
  sendBtn: 'send-btn',
}))

describe('ChatBox', () => {
  beforeEach(() => {
    axios.post.mockReset()
    toast.error.mockReset()
  })

  const renderChatBox = (token = 'test-token') =>
    render(<ChatBox props={{ token, currentThread: 'friend-1' }} />)

  test('sends a message with the current thread and auth token, then clears input', async () => {
    axios.post.mockResolvedValue({})
    renderChatBox()

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello there' } })
    fireEvent.click(screen.getByRole('button', { name: 'send' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        '/api/messages',
        { receiver: 'friend-1', content: 'Hello there' },
        { headers: { 'x-auth-token': 'test-token' } }
      )
    )
    await waitFor(() => expect(screen.getByRole('textbox').value).toBe(''))
  })

  test('does not send when the input is empty', () => {
    renderChatBox()

    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(axios.post).not.toHaveBeenCalled()
  })

  test('does not send when there is no token', () => {
    renderChatBox(null)

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(axios.post).not.toHaveBeenCalled()
  })

  test('shows the API error when sending fails', async () => {
    axios.post.mockRejectedValue({ response: { data: { message: 'Message failed' } } })
    renderChatBox()

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'send' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Message failed'))
  })
})
