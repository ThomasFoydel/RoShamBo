import React, { useContext, useEffect } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import Store, { CTX } from 'context/Store'
import Auth from './Auth'

jest.mock('axios', () => ({
  post: jest.fn(),
}))

jest.mock('react-toastify', () => ({
  toast: { error: jest.fn() },
}))

jest.mock('customHooks/useClasses', () => () => ({
  modalBody: 'modal-body',
  authPaper: 'auth-paper',
  avatar: 'avatar',
  button: 'button',
  switch: 'switch',
  forgotPw: 'forgot-pw',
  input: 'input',
}))

const StateProbe = () => {
  const [state] = useContext(CTX)
  const location = useLocation()

  return (
    <output data-testid="auth-state">
      {JSON.stringify({ ...state, pathname: location.pathname })}
    </output>
  )
}

const ModalOpener = () => {
  const [, updateState] = useContext(CTX)

  useEffect(() => {
    updateState({ type: 'AUTH_MODAL', payload: true })
  }, [updateState])

  return null
}

const renderAuth = ({ path = '/' } = {}) =>
  render(
    <Store>
      <MemoryRouter initialEntries={[path]}>
        <ModalOpener />
        <Auth />
        <StateProbe />
      </MemoryRouter>
    </Store>
  )

const getState = () => JSON.parse(screen.getByTestId('auth-state').textContent)

describe('Auth', () => {
  beforeEach(() => {
    axios.post.mockReset()
    toast.error.mockReset()
  })

  test('renders the login form and switches to registration', () => {
    renderAuth()

    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeTruthy()
    expect(screen.getByPlaceholderText('Enter email')).toBeTruthy()
    expect(screen.getByPlaceholderText('Enter password')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Forgot password?' }).getAttribute('href')).toBe(
      '/forgot-pw'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }))

    expect(screen.getByRole('heading', { name: 'Register' })).toBeTruthy()
    expect(screen.getByPlaceholderText('Enter name')).toBeTruthy()
    expect(screen.getByPlaceholderText('Confirm password')).toBeTruthy()
  })

  test('logs in, persists remember preference, closes modal, and redirects to how-to', async () => {
    axios.post.mockResolvedValue({
      data: {
        token: 'login-token',
        user: { _id: 'user-1', name: 'Player', messages: {}, friends: [] },
      },
    })

    renderAuth()

    fireEvent.change(screen.getByPlaceholderText('Enter email'), {
      target: { value: 'player@example.com' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByLabelText('Remember me'))
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith('/api/auth/login', {
        email: 'player@example.com',
        password: 'password123',
      })
    )

    await waitFor(() => {
      expect(getState().isLoggedIn).toBe(true)
      expect(getState().auth.token).toBe('login-token')
      expect(getState().authModal).toBe(false)
      expect(getState().pathname).toBe('/howto')
    })

    expect(localStorage.getItem('roshambo-token')).toBe('login-token')
    expect(localStorage.getItem('remember')).toBe('false')
  })

  test('shows the API error message when login fails', async () => {
    axios.post.mockRejectedValue({
      response: { data: { message: 'Invalid credentials' } },
    })

    renderAuth()

    fireEvent.change(screen.getByPlaceholderText('Enter email'), {
      target: { value: 'player@example.com' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter password'), {
      target: { value: 'wrong-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Invalid credentials'))
    expect(getState().isLoggedIn).toBe(false)
  })

  test('uses a fallback error message when the API response has no message', async () => {
    axios.post.mockRejectedValue({})

    renderAuth()

    fireEvent.change(screen.getByPlaceholderText('Enter email'), {
      target: { value: 'player@example.com' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter password'), {
      target: { value: 'wrong-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('login failed'))
  })

  test('registers a user and returns to the login form', async () => {
    axios.post.mockResolvedValue({
      data: {
        token: 'register-token',
        user: { _id: 'user-2', name: 'New Player', messages: {}, friends: [] },
      },
    })

    renderAuth()
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }))

    fireEvent.change(screen.getByPlaceholderText('Enter email'), {
      target: { value: 'new@example.com' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter name'), {
      target: { value: 'New Player' },
    })
    fireEvent.change(screen.getByPlaceholderText('Enter password'), {
      target: { value: 'password123' },
    })
    fireEvent.change(screen.getByPlaceholderText('Confirm password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith('/api/auth/register', {
        email: 'new@example.com',
        name: 'New Player',
        password: 'password123',
        confirmpassword: 'password123',
      })
    )

    await waitFor(() => {
      expect(getState().isLoggedIn).toBe(true)
      expect(getState().auth.token).toBe('register-token')
      expect(getState().pathname).toBe('/howto')
    })
  })

  test('switches back to login from registration', () => {
    renderAuth()

    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeTruthy()
  })

  test('closes the modal when Escape is pressed', () => {
    renderAuth()

    fireEvent.keyDown(document.querySelector('.MuiDialog-root'), { key: 'Escape', code: 'Escape' })

    expect(getState().authModal).toBe(false)
  })

  test('clears redirect state when navigating to how-to', async () => {
    axios.post.mockResolvedValue({
      data: {
        token: 'login-token',
        user: { _id: 'user-1', name: 'Player', messages: {}, friends: [] },
      },
    })

    renderAuth({ path: '/howto' })

    expect(screen.getByRole('heading', { name: 'Sign In' })).toBeTruthy()
    expect(getState().pathname).toBe('/howto')
  })
})
