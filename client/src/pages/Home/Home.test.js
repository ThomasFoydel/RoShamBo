import React from 'react'
import { render, screen } from '@testing-library/react'
import Home from './Home'

jest.mock('assets/images/hands.gif', () => 'hands.gif')
jest.mock('components/FriendRequests/FriendRequests', () => () => <div>Friend requests</div>)
jest.mock('customHooks/useClasses', () => () => ({
  home: 'home',
  hands: 'hands',
}))

describe('Home', () => {
  test('renders the hand illustration and friend requests', () => {
    render(<Home />)

    expect(
      screen.getByRole('img', { name: 'two hands throwing scissors and paper' }).getAttribute('src')
    ).toBe('hands.gif')
    expect(screen.getByText('Friend requests')).toBeTruthy()
  })
})
