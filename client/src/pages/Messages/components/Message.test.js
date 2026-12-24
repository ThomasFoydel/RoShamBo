import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Message from './Message'

jest.mock('customHooks/useClasses', () => () => ({
  message: 'message',
  mine: 'mine',
  authorSection: 'author-section',
  mineAuthorSection: 'mine-author-section',
  profileLink: 'profile-link',
  senderProfilePic: 'sender-profile-pic',
  messageContent: 'message-content',
  senderName: 'sender-name',
  noBackground: 'no-background',
}))

describe('Message', () => {
  const message = {
    _id: 'message-1',
    sender: { _id: 'sender-1', name: 'Alice', profilePic: null },
    content: 'Hello from Alice',
  }

  const renderMessage = (userId = 'other-user', overrides = {}) =>
    render(
      <MemoryRouter>
        <Message props={{ message: { ...message, ...overrides }, userId }} />
      </MemoryRouter>
    )

  test('renders the sender, profile link, fallback avatar, and content', () => {
    renderMessage()

    expect(screen.getByText('Alice').closest('a').getAttribute('href')).toBe('/profile/sender-1')
    expect(screen.queryByText('A')).toBeNull()
    expect(screen.getByText('Hello from Alice')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('src')).toBe('/api/images/null')
  })

  test('applies the own-message styling when the sender is the current user', () => {
    const { container } = renderMessage('sender-1')

    expect(container.querySelector('.mine')).toBeTruthy()
    expect(container.querySelector('.mine-author-section')).toBeTruthy()
  })

  test('does not apply own-message styling to another sender', () => {
    const { container } = renderMessage()

    expect(container.querySelector('.mine')).toBeNull()
    expect(container.querySelector('.mine-author-section')).toBeNull()
  })

  test('uses the sender profile image instead of an initial', () => {
    renderMessage('other-user', {
      sender: { ...message.sender, profilePic: 'alice.png' },
    })

    expect(screen.getByRole('img').getAttribute('src')).toBe('/api/images/alice.png')
    expect(screen.queryByText('A')).toBeNull()
  })
})
