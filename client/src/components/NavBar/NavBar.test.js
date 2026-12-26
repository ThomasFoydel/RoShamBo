import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { CTX } from 'context/Store'
import theme from 'theme/Theme'
import Header from './NavBar'

jest.mock('@mui/material', () => ({
  ...jest.requireActual('@mui/material'),
  useMediaQuery: jest.fn(),
}))
jest.mock('@mui/material/useScrollTrigger', () => jest.fn(() => false))
jest.mock('customHooks/useClasses', () => () => new Proxy({}, { get: (_, name) => String(name) }))

const { useMediaQuery } = require('@mui/material')

const RouteProbe = () => <div data-testid="current-route">{useLocation().pathname}</div>

const renderNavBar = ({ isLoggedIn = false, mobile = false, path = '/' } = {}) => {
  const updateState = jest.fn()
  const state = { isLoggedIn, user: { id: 'user-1' } }
  useMediaQuery.mockReturnValue(mobile)

  const result = render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[path]}>
        <CTX.Provider value={[state, updateState]}>
          <Header />
          <RouteProbe />
        </CTX.Provider>
      </MemoryRouter>
    </ThemeProvider>
  )

  return { ...result, updateState }
}

describe('NavBar', () => {
  beforeEach(() => useMediaQuery.mockReset())

  test('shows public routes and opens sign-in on desktop when logged out', () => {
    const { updateState } = renderNavBar()

    expect(screen.getByRole('tab', { name: 'Home' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Forum' })).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Battle' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Profile' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Messages' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(updateState).toHaveBeenCalledWith({ type: 'AUTH_MODAL', payload: true })
  })

  test('shows authenticated routes and dispatches logout on desktop', () => {
    const { updateState } = renderNavBar({ isLoggedIn: true, path: '/messages' })

    ;['Home', 'Battle', 'Profile', 'Messages', 'Forum'].forEach((name) => {
      expect(screen.getByRole('tab', { name })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(updateState).toHaveBeenCalledWith({ type: 'LOGOUT' })
  })

  test('opens the mobile drawer with public routes and signs in', () => {
    const { container, updateState } = renderNavBar({ mobile: true })

    fireEvent.click(container.querySelector('.MuiIconButton-root'))
    expect(screen.getByText('Home')).toBeTruthy()
    expect(screen.getByText('Forum')).toBeTruthy()
    expect(screen.getByText('Sign In')).toBeTruthy()
    expect(screen.queryByText('Battle')).toBeNull()

    fireEvent.click(screen.getByText('Sign In'))
    expect(updateState).toHaveBeenCalledWith({ type: 'AUTH_MODAL', payload: true })
  })

  test('navigates to Forum and closes the mobile drawer', async () => {
    const { container } = renderNavBar({ mobile: true })

    fireEvent.click(container.querySelector('.MuiIconButton-root'))
    fireEvent.click(screen.getByText('Forum'))

    expect(screen.getByTestId('current-route').textContent).toBe('/forum')
    await waitFor(() =>
      expect(document.body.querySelector('.MuiDrawer-root').getAttribute('aria-hidden')).toBe(
        'true'
      )
    )
  })

  test('closes the mobile drawer when its menu button is clicked again', async () => {
    const { container } = renderNavBar({ mobile: true })
    const menuButton = container.querySelector('.MuiIconButton-root')

    fireEvent.click(menuButton)
    expect(screen.getByText('Sign In')).toBeTruthy()

    fireEvent.click(menuButton)
    await waitFor(() =>
      expect(document.body.querySelector('.MuiDrawer-root').getAttribute('aria-hidden')).toBe(
        'true'
      )
    )
  })

  test('closes the mobile drawer when its backdrop is clicked', async () => {
    const { container } = renderNavBar({ mobile: true })

    fireEvent.click(container.querySelector('.MuiIconButton-root'))
    expect(screen.getByText('Sign In')).toBeTruthy()

    fireEvent.click(document.body.querySelector('.MuiBackdrop-root'))
    await waitFor(() =>
      expect(document.body.querySelector('.MuiDrawer-root').getAttribute('aria-hidden')).toBe(
        'true'
      )
    )
  })

  test('renders the logo as a home link and resets the active tab', () => {
    renderNavBar({ isLoggedIn: true, path: '/messages' })

    const logo = screen.getByAltText('three hands logo')
    expect(logo.closest('a').getAttribute('href')).toBe('/')
    fireEvent.click(logo.closest('a'))
    expect(screen.getByRole('tab', { name: 'Home' }).getAttribute('aria-selected')).toBe('true')
  })

  test('shows authenticated mobile routes and dispatches logout', () => {
    const { container, updateState } = renderNavBar({ isLoggedIn: true, mobile: true })

    fireEvent.click(container.querySelector('.MuiIconButton-root'))
    ;['Home', 'Battle', 'Profile', 'Messages', 'Forum'].forEach((name) => {
      expect(screen.getByText(name)).toBeTruthy()
    })

    fireEvent.click(screen.getByText('Log out'))
    expect(updateState).toHaveBeenCalledWith({ type: 'LOGOUT' })
  })
})
