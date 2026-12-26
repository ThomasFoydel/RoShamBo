import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Battle from './Battle'

jest.mock('customHooks/useClasses', () => () => ({
  battlePage: 'battlePage',
  heading: 'heading',
  title: 'title',
  subtitle: 'subtitle',
  options: 'options',
  card: 'card',
  iconContainer: 'iconContainer',
  icon: 'icon',
  cardTitle: 'cardTitle',
  description: 'description',
  arrow: 'arrow',
}))

const renderBattle = () =>
  render(
    <MemoryRouter>
      <Battle />
    </MemoryRouter>
  )

describe('Battle', () => {
  test('renders the battle heading and subtitle', () => {
    renderBattle()

    expect(screen.getByRole('heading', { name: 'Choose Your Battle' })).toBeTruthy()
    expect(screen.getByText('Pick an opponent and get ready to play.')).toBeTruthy()
  })

  test('renders all three battle options and descriptions', () => {
    renderBattle()

    expect(screen.getByText('Play with Friends')).toBeTruthy()
    expect(screen.getByText('Challenge someone on your friends list to a match.')).toBeTruthy()
    expect(screen.getByText('Random Opponent')).toBeTruthy()
    expect(
      screen.getByText('Find another player online and see who comes out on top.')
    ).toBeTruthy()
    expect(screen.getByText('Play Computer')).toBeTruthy()
    expect(screen.getByText('Practice your strategy against the computer.')).toBeTruthy()
  })

  test('links each battle option to its corresponding page', () => {
    renderBattle()

    expect(screen.getByRole('link', { name: /Play with Friends/ }).getAttribute('href')).toBe(
      '/battle/friends'
    )
    expect(screen.getByRole('link', { name: /Random Opponent/ }).getAttribute('href')).toBe(
      '/battle/random'
    )
    expect(screen.getByRole('link', { name: /Play Computer/ }).getAttribute('href')).toBe(
      '/battle/computer'
    )
  })
})
