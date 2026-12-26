import React, { useContext } from 'react'
import { act, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { toast } from 'react-toastify'
import Store, { CTX } from 'context/Store'
import MessageNotifications from './MessageNotifications'

jest.mock('react-toastify', () => ({
  toast: { info: jest.fn() },
}))

jest.mock('customHooks/useClasses', () => () => ({
  link: 'message-link',
  top: 'message-top',
}))

const StateProbe = () => {
  const [state] = useContext(CTX)
  return <output data-testid="current-thread">{String(state.currentThread)}</output>
}

const message = {
  sender: { _id: 'sender-1', name: 'Player One' },
  content: 'This is a notification message that is longer than thirty characters.',
}

const renderNotifications = ({ path = '/', socketLoaded = true } = {}) => {
  const socket = { on: jest.fn(), off: jest.fn() }
  const socketRef = { current: socket }

  const result = render(
    <Store>
      <MemoryRouter initialEntries={[path]}>
        <MessageNotifications socketRef={socketRef} socketLoaded={socketLoaded} />
        <StateProbe />
      </MemoryRouter>
    </Store>
  )

  return { ...result, socket }
}

describe('MessageNotifications', () => {
  beforeEach(() => toast.info.mockClear())

  test('subscribes and displays a truncated notification outside messages', () => {
    const { socket } = renderNotifications()
    expect(socket.on).toHaveBeenCalledTimes(1)
    expect(socket.on).toHaveBeenCalledWith('chat-message-notification', expect.any(Function))

    socket.on.mock.calls[0][1](message)

    expect(toast.info).toHaveBeenCalledWith(expect.anything(), { icon: false })
    expect(toast.info.mock.calls[0][0].props.children.props.children[1]).toBe(
      'This is a notification message...'
    )
  })

  test('notification link opens messages and selects the sender thread', () => {
    const { socket, container } = renderNotifications()
    socket.on.mock.calls[0][1](message)

    const notification = toast.info.mock.calls[0][0]
    act(() => notification.props.children.props.onClick())

    expect(container.querySelector('[data-testid="current-thread"]').textContent).toBe('sender-1')
  })

  test('does not display notifications while already on messages', () => {
    const { socket } = renderNotifications({ path: '/messages' })
    socket.on.mock.calls[0][1](message)
    expect(toast.info).not.toHaveBeenCalled()
  })

  test('does not subscribe before the socket is loaded', () => {
    const { socket } = renderNotifications({ socketLoaded: false })
    expect(socket.on).not.toHaveBeenCalled()
  })

  test('unsubscribes and ignores events after unmount', () => {
    const { socket, unmount } = renderNotifications()
    const callback = socket.on.mock.calls[0][1]

    unmount()

    expect(socket.off).toHaveBeenCalledWith('chat-message-notification')
    callback(message)
    expect(toast.info).not.toHaveBeenCalled()
  })
  test('displays short messages without truncation', () => {
    const { socket } = renderNotifications()
    socket.on.mock.calls[0][1]({
      ...message,
      content: 'Short message',
    })

    expect(toast.info.mock.calls[0][0].props.children.props.children[1]).toBe('Short message')
  })

  test('does not subscribe or unsubscribe when the socket is unavailable', () => {
    const socketRef = { current: null }
    const { unmount } = render(
      <Store>
        <MemoryRouter>
          <MessageNotifications socketRef={socketRef} socketLoaded />
        </MemoryRouter>
      </Store>
    )

    unmount()
    expect(toast.info).not.toHaveBeenCalled()
  })
})
