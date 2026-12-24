import React from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import { toast } from 'react-toastify'
import MessageBox from './MessageBox'

jest.mock('axios')
jest.mock('react-toastify', () => ({
  toast: { error: jest.fn() },
}))
jest.mock('customHooks/useClasses', () => () => ({ thread: 'thread' }))
jest.mock('./Message', () => ({ props }) => (
  <div data-testid="message">{props.message.content}</div>
))

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn()
})

describe('MessageBox', () => {
  const messages = [
    { _id: 'message-1', content: 'Hello' },
    { _id: 'message-2', content: 'How are you?' },
  ]

  let socket

  const renderMessageBox = (overrides = {}) => {
    const props = {
      currentThread: 'friend-1',
      token: 'test-token',
      socket,
      userId: 'user-1',
      ...overrides,
    }

    return render(<MessageBox props={props} />)
  }

  beforeEach(() => {
    jest.clearAllMocks()
    axios.get.mockResolvedValue({ data: { messages: [] } })
    socket = {
      on: jest.fn(),
      off: jest.fn(),
    }
  })

  test('loads and renders the selected conversation', async () => {
    axios.get.mockResolvedValue({ data: { messages } })

    renderMessageBox()

    expect(axios.get).toHaveBeenCalledWith('/api/messages/friend-1', {
      headers: { 'x-auth-token': 'test-token' },
    })
    expect(await screen.findByText('Hello')).toBeTruthy()
    expect(screen.getByText('How are you?')).toBeTruthy()
  })

  test('appends socket messages involving the selected friend', async () => {
    renderMessageBox()

    await waitFor(() =>
      expect(socket.on).toHaveBeenCalledWith('chat-message', expect.any(Function))
    )

    const handler = socket.on.mock.calls.find(([event]) => event === 'chat-message')[1]

    act(() => {
      handler({
        _id: 'unrelated',
        sender: { _id: 'someone-else' },
        receiver: 'another-user',
        content: 'Ignore this',
      })
      handler({
        _id: 'incoming',
        sender: { _id: 'friend-1' },
        receiver: 'user-1',
        content: 'Incoming message',
      })
      handler({
        _id: 'outgoing',
        sender: { _id: 'user-1' },
        receiver: 'friend-1',
        content: 'Outgoing message',
      })
    })

    expect(screen.queryByText('Ignore this')).toBeNull()
    expect(screen.getByText('Incoming message')).toBeTruthy()
    expect(screen.getByText('Outgoing message')).toBeTruthy()
  })

  test('clears the conversation when no friend is selected', async () => {
    axios.get.mockResolvedValue({ data: { messages } })

    const { rerender } = renderMessageBox()

    expect(await screen.findByText('Hello')).toBeTruthy()

    rerender(
      <MessageBox
        props={{
          currentThread: null,
          token: 'test-token',
          socket,
          userId: 'user-1',
        }}
      />
    )

    await waitFor(() => expect(screen.queryByText('Hello')).toBeNull())
    expect(axios.get).toHaveBeenCalledTimes(1)
  })

  test('does not request messages without a token', () => {
    renderMessageBox({ token: null })

    expect(axios.get).not.toHaveBeenCalled()
  })

  test('shows an API error when loading messages fails', async () => {
    axios.get.mockRejectedValue({
      response: { data: { message: 'Unable to load messages' } },
    })

    renderMessageBox()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to load messages'))
  })

  test('removes the socket listener when unmounted', () => {
    const { unmount } = renderMessageBox()

    unmount()

    expect(socket.off).toHaveBeenCalledWith('chat-message')
  })
})
