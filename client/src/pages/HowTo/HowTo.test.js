import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import HowTo from './HowTo'

jest.mock('assets/images/instructions.gif', () => 'instructions.gif')
jest.mock('customHooks/useClasses', () => () => ({
  container: 'container',
  hands: 'hands',
  link: 'link',
}))

describe('HowTo', () => {
  test('renders the instructions and gesture illustration', () => {
    render(
      <MemoryRouter>
        <HowTo />
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { name: 'Instructions' })).toBeTruthy()
    expect(
      screen
        .getByRole('img', {
          name: 'rock paper scissors bird and tree gestures',
        })
        .getAttribute('src')
    ).toBe('instructions.gif')
    expect(screen.getByText('For best results, use good lighting')).toBeTruthy()
  })

  test('links to the forum, battles, profile, and messages', () => {
    render(
      <MemoryRouter>
        <HowTo />
      </MemoryRouter>
    )

    expect(screen.getByRole('link', { name: 'forum' }).getAttribute('href')).toBe('/forum')
    expect(screen.getByRole('link', { name: 'battle page' }).getAttribute('href')).toBe('/battle')
    expect(screen.getByRole('link', { name: 'profile info' }).getAttribute('href')).toBe(
      '/profile/edit'
    )
    expect(screen.getByRole('link', { name: 'message' }).getAttribute('href')).toBe('/messages')
  })
})
