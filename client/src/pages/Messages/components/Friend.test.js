import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import Friend from './Friend'

jest.mock('customHooks/useClasses', () => () => ({
  friend: 'friend',
  friendProfilePic: 'friend-profile-pic',
  friendName: 'friend-name',
  noBackground: 'no-background',
}))

describe('Friend', () => {
  const handleSelectFriend = jest.fn()

  beforeEach(() => handleSelectFriend.mockReset())

  test('renders the friend name and fallback avatar, then selects the friend', () => {
    render(
      <Friend
        props={{
          friend: { _id: 'friend-1', name: 'Alice', profilePic: null },
          handleSelectFriend,
        }}
      />
    )

    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('src')).toBe('/api/images/null')
    fireEvent.click(screen.getByText('Alice'))
    expect(handleSelectFriend).toHaveBeenCalledWith('friend-1')
  })

  test('uses the profile image when one is available', () => {
    render(
      <Friend
        props={{
          friend: { _id: 'friend-2', name: 'Bob', profilePic: 'bob.png' },
          handleSelectFriend,
        }}
      />
    )

    expect(screen.getByRole('img').getAttribute('src')).toBe('/api/images/bob.png')
    expect(screen.queryByText('B')).toBeNull()
  })

  test('does not render an avatar initial when the friend has no name', () => {
    render(
      <Friend
        props={{
          friend: { _id: 'friend-3', name: '', profilePic: null },
          handleSelectFriend,
        }}
      />
    )

    expect(document.querySelector('.friend-name').textContent).toBe('')
  })
})
