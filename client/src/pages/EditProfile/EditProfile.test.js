import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { toast } from 'react-toastify'
import axios from 'axios'
import { CTX } from 'context/Store'
import EditProfile from './EditProfile'

const mockNavigate = jest.fn()

jest.mock('axios', () => ({ put: jest.fn(), post: jest.fn() }))
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}))
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}))
jest.mock(
  'customHooks/useClasses',
  () => () =>
    new Proxy(
      {},
      {
        get: (_, key) => String(key),
      }
    )
)
jest.mock('components/ImageUpload/ImageUpload', () => ({ props }) => (
  <div>
    <button onClick={props.toggle}>{props.buttonText}</button>
    <button
      onClick={() => {
        const file = new Blob(['image'], { type: 'image/png' })
        Object.defineProperty(file, 'name', { value: 'avatar.png' })
        props.handleFile([file])
      }}
    >
      Select image
    </button>
    <button onClick={() => props.handleSubmit()}>Save image</button>
    <button onClick={props.handleDelete}>Delete image</button>
  </div>
))

const user = {
  id: 'user-1',
  name: 'Player One',
  displayEmail: 'player@example.com',
  bio: 'A profile bio',
  profilePic: 'profile.png',
}
const updateState = jest.fn()

const renderPage = (currentUser = user, currentAuth = { token: 'test-token' }) =>
  render(
    <CTX.Provider value={[{ user: currentUser, auth: currentAuth }, updateState]}>
      <MemoryRouter>
        <EditProfile />
      </MemoryRouter>
    </CTX.Provider>
  )

describe('EditProfile', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('renders current profile values and profile picture', () => {
    renderPage()

    expect(screen.getByRole('textbox', { name: 'Name' }).value).toBe('Player One')
    expect(screen.getByRole('textbox', { name: 'Display email' }).value).toBe('player@example.com')
    expect(screen.getByRole('textbox', { name: 'Bio' }).value).toBe('A profile bio')
    expect(screen.getByRole('img', { name: 'Your profile picture' }).getAttribute('src')).toBe(
      '/api/images/profile.png'
    )
    expect(screen.getByRole('link', { name: 'Close edit profile' }).getAttribute('href')).toBe(
      '/profile/user-1'
    )
  })

  test('renders profile values when authentication data is missing', () => {
    renderPage(user, null)

    expect(screen.getByRole('textbox', { name: 'Name' }).value).toBe('Player One')
  })

  test('updates fields and submits the edited profile', async () => {
    axios.put.mockResolvedValue({ data: { user: { ...user, name: 'Updated Player' } } })
    renderPage()

    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Updated Player' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() =>
      expect(axios.put).toHaveBeenCalledWith(
        '/api/user/profiles',
        { name: 'Updated Player', displayEmail: user.displayEmail, bio: user.bio },
        { headers: { 'x-auth-token': 'test-token' } }
      )
    )
    expect(updateState).toHaveBeenCalledWith({
      type: 'UPDATE_USER_INFO',
      payload: { update: { ...user, name: 'Updated Player' } },
    })
    expect(mockNavigate).toHaveBeenCalledWith('/profile/user-1')
    expect(toast.success).toHaveBeenCalledWith('Profile updated.')
  })

  test('displays server validation errors', async () => {
    axios.put.mockRejectedValue({
      response: {
        status: 400,
        data: { message: 'Invalid profile', errors: { name: 'Name is too short' } },
      },
    })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect((await screen.findByText('Name is too short')).textContent).toBe('Name is too short')
    expect(toast.error).toHaveBeenCalledWith('Invalid profile')

    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Updated Name' },
    })
    await waitFor(() => expect(screen.queryByText('Name is too short')).toBeNull())
  })

  test('uploads the selected profile image and updates application state', async () => {
    axios.post.mockResolvedValue({ data: { profilePic: 'new-profile.png' } })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Select image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }))

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith('/api/images', expect.any(FormData), {
        headers: { 'x-auth-token': 'test-token' },
      })
    )
    expect(axios.post.mock.calls[0][1].get('image').name).toBe('avatar.png')
    expect(updateState).toHaveBeenCalledWith({
      type: 'CHANGE_PROFILE_PIC',
      payload: { profilePic: 'new-profile.png' },
    })
  })

  test('displays the server message when profile image upload fails', async () => {
    axios.post.mockRejectedValue({
      response: { data: { message: 'Image is too large' } },
    })
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Select image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Image is too large'))
    expect(updateState).not.toHaveBeenCalled()
  })

  test('shows a fallback message when image upload fails without a server message', async () => {
    axios.post.mockRejectedValue({})
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Select image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Image upload failed.'))
  })

  test('does not upload when no image is selected or the selection is deleted', () => {
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Save image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete image' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }))

    expect(axios.post).not.toHaveBeenCalled()
  })

  test('shows a fallback message when profile update fails without a server message', async () => {
    axios.put.mockRejectedValue({})
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Unable to update profile.'))
    expect(updateState).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  test('renders nothing when there is no authenticated user', () => {
    const { container } = renderPage(null)

    expect(container.firstChild).toBeNull()
  })
})
