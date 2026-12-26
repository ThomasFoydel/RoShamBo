import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { CTX } from 'context/Store'
import FriendRequests from './FriendRequests'

jest.mock('axios', () => ({
  put: jest.fn(),
  delete: jest.fn(),
}))

jest.mock('react-toastify', () => ({
  toast: { error: jest.fn(), success: jest.fn() },
}))

jest.mock('customHooks/useClasses', () => () => ({
  friendRequests: 'friend-requests',
  friendRequest: 'friend-request',
  name: 'name',
  actions: 'actions',
  acceptBtn: 'accept',
  rejectBtn: 'reject',
  pagination: 'pagination',
}))

jest.mock('components/ConfirmationDialog', () => ({
  __esModule: true,
  default: ({ open, title, message, confirmText, onConfirm, onClose }) =>
    open ? (
      <div role="dialog">
        <h2>{title}</h2>
        <p>{message}</p>
        <button onClick={onClose}>Cancel</button>
        <button onClick={onConfirm}>{confirmText}</button>
      </div>
    ) : null,
}))

const makeRequests = (count) =>
  Array.from({ length: count }, (_, index) => ({
    _id: `request-${index + 1}`,
    sender: { _id: `user-${index + 1}`, name: `Player ${index + 1}` },
  }))

const renderRequests = (friendRequests = []) => {
  const updateState = jest.fn()
  const state = {
    auth: { token: 'test-token' },
    friendRequests,
  }

  render(
    <CTX.Provider value={[state, updateState]}>
      <FriendRequests />
    </CTX.Provider>
  )

  return updateState
}

describe('FriendRequests', () => {
  beforeEach(() => {
    axios.put.mockReset()
    axios.delete.mockReset()
    toast.success.mockReset()
    toast.error.mockReset()
  })

  test('renders the empty state', () => {
    renderRequests()

    expect(screen.getByText('No Pending Friend Requests')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull()
  })

  test('accepts a request and updates friend state', async () => {
    const newFriend = { _id: 'user-1', name: 'Player 1' }
    axios.put.mockResolvedValue({ data: { newFriend } })
    const updateState = renderRequests(makeRequests(1))

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }))

    await waitFor(() => {
      expect(axios.put).toHaveBeenCalledWith(
        '/api/user/friendships',
        { friendshipId: 'request-1', accept: true },
        { headers: { 'x-auth-token': 'test-token' } }
      )
      expect(updateState).toHaveBeenCalledWith({
        type: 'REMOVE_FRIEND_REQUEST',
        payload: { _id: 'request-1' },
      })
      expect(updateState).toHaveBeenCalledWith({
        type: 'ADD_FRIEND',
        payload: newFriend,
      })
      expect(toast.success).toHaveBeenCalledWith('Friend request accepted')
    })
  })

  test('shows an error when accepting a request fails', async () => {
    axios.put.mockRejectedValue({
      response: { data: { message: 'Accept failed' } },
    })
    renderRequests(makeRequests(1))

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Accept failed')
    })
  })

  test('rejects a request only after confirmation', async () => {
    axios.delete.mockResolvedValue({})
    const updateState = renderRequests(makeRequests(1))

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(axios.delete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Reject Request' }))

    await waitFor(() => {
      expect(axios.delete).toHaveBeenCalledWith('/api/user/friendships/user-1', {
        headers: { 'x-auth-token': 'test-token' },
      })
      expect(updateState).toHaveBeenCalledWith({
        type: 'REMOVE_FRIEND_REQUEST',
        payload: { _id: 'request-1' },
      })
      expect(toast.success).toHaveBeenCalledWith('Friend request rejected')
    })
  })

  test('closes rejection confirmation without rejecting', () => {
    renderRequests(makeRequests(1))

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(axios.delete).not.toHaveBeenCalled()
  })

  test('shows an error when rejecting a request fails', async () => {
    axios.delete.mockRejectedValue({
      response: { data: { message: 'Reject failed' } },
    })
    renderRequests(makeRequests(1))

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reject Request' }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Reject failed')
    })
  })

  test('paginates requests and displays five per page', () => {
    renderRequests(makeRequests(7))

    expect(screen.getByText('Player 1')).toBeTruthy()
    expect(screen.getByText('Player 5')).toBeTruthy()
    expect(screen.queryByText('Player 6')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }))

    expect(screen.getByText('Player 6')).toBeTruthy()
    expect(screen.getByText('Player 7')).toBeTruthy()
    expect(screen.queryByText('Player 1')).toBeNull()
  })

  test('resets to the first page when the request count changes', () => {
    const updateState = jest.fn()
    const state = { auth: { token: 'test-token' }, friendRequests: makeRequests(7) }
    const { rerender } = render(
      <CTX.Provider value={[state, updateState]}>
        <FriendRequests />
      </CTX.Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }))
    expect(screen.getByText('Player 6')).toBeTruthy()

    state.friendRequests = makeRequests(6)
    rerender(
      <CTX.Provider value={[state, updateState]}>
        <FriendRequests />
      </CTX.Provider>
    )

    expect(screen.getByText('Player 1')).toBeTruthy()
    expect(screen.queryByText('Player 6')).toBeNull()
  })
})
