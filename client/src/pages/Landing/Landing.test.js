import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import Landing from './Landing'
import { CTX } from 'context/Store'

jest.mock('assets/images/weaponsystem.png', () => 'weaponsystem.png')
jest.mock('customHooks/useClasses', () => () => ({
  container: 'container',
  title: 'title',
  weaponSystem: 'weaponSystem',
  startBtn: 'startBtn',
}))

describe('Landing', () => {
  test('renders the weapon system and title', () => {
    render(
      <CTX.Provider value={[{}, jest.fn()]}>
        <Landing />
      </CTX.Provider>
    )

    expect(screen.getByRole('img', { name: /weapons system:/ }).getAttribute('src')).toBe(
      'weaponsystem.png'
    )
    expect(screen.getByText('ROSHAMBO')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Get Started' })).toBeTruthy()
  })

  test('opens the authentication modal when Get Started is clicked', () => {
    const dispatch = jest.fn()

    render(
      <CTX.Provider value={[{}, dispatch]}>
        <Landing />
      </CTX.Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'AUTH_MODAL',
      payload: true,
    })
  })
})
