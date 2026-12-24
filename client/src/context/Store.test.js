import { reducer } from './Store'

describe('Store reducer', () => {
  let state

  beforeEach(() => {
    localStorage.clear()
    state = {
      messages: {},
      authModal: false,
      isLoggedIn: false,
      authInitialized: false,
      friendRequests: [],
      lastDeletedFriendshipId: null,
      currentThread: null,
      auth: { token: null },
      user: { name: '', displayEmail: '', id: null, friends: [] },
    }
  })

  test('initializes authentication after a successful login', () => {
    const user = {
      _id: 'user-1',
      name: 'Player',
      messages: { 'user-2': [] },
    }

    const next = reducer(state, {
      type: 'LOGIN',
      payload: {
        token: 'jwt-token',
        user,
        remember: true,
        friendRequests: [{ _id: 'request-1' }],
      },
    })

    expect(next.authInitialized).toBe(true)
    expect(next.isLoggedIn).toBe(true)
    expect(next.auth).toEqual({ token: 'jwt-token' })
    expect(next.user).toEqual({ ...user, id: 'user-1', friends: [] })
    expect(next.messages).toEqual(user.messages)
    expect(next.friendRequests).toEqual([{ _id: 'request-1' }])
    expect(next.authModal).toBe(false)
    expect(localStorage.getItem('roshambo-token')).toBe('jwt-token')
    expect(localStorage.getItem('remember')).toBe('true')
  })

  test('defaults missing friends and friend requests to empty arrays on login', () => {
    const next = reducer(state, {
      type: 'LOGIN',
      payload: {
        token: 'jwt-token',
        user: { _id: 'user-1', messages: {} },
        remember: false,
      },
    })

    expect(next.user.friends).toEqual([])
    expect(next.friendRequests).toEqual([])
    expect(localStorage.getItem('remember')).toBe('false')
  })

  test('logs out and clears persisted authentication and friendship state', () => {
    localStorage.setItem('roshambo-token', 'jwt-token')
    localStorage.setItem('remember', 'true')

    const next = reducer(
      {
        ...state,
        isLoggedIn: true,
        friendRequests: [{ _id: 'request-1' }],
        lastDeletedFriendshipId: 'friendship-1',
        auth: { token: 'jwt-token' },
      },
      { type: 'LOGOUT' }
    )

    expect(next.isLoggedIn).toBe(false)
    expect(next.authInitialized).toBe(true)
    expect(next.auth).toEqual({ token: null })
    expect(next.user).toEqual({ name: '', displayEmail: '' })
    expect(next.friendRequests).toEqual([])
    expect(next.lastDeletedFriendshipId).toBeNull()
    expect(localStorage.getItem('roshambo-token')).toBeNull()
    expect(localStorage.getItem('remember')).toBeNull()
  })

  test('initializes authentication without changing other state', () => {
    const next = reducer(state, { type: 'AUTH_INITIALIZED' })

    expect(next.authInitialized).toBe(true)
    expect(next.user).toBe(state.user)
  })

  test('opens and closes the authentication modal', () => {
    expect(reducer(state, { type: 'AUTH_MODAL', payload: true }).authModal).toBe(true)
    expect(reducer(state, { type: 'AUTH_MODAL', payload: false }).authModal).toBe(false)
  })

  test('updates the profile picture and user information immutably', () => {
    const withPicture = reducer(state, {
      type: 'CHANGE_PROFILE_PIC',
      payload: { profilePic: 'profile.png' },
    })

    expect(withPicture.user.profilePic).toBe('profile.png')
    expect(state.user.profilePic).toBeUndefined()

    const withInfo = reducer(withPicture, {
      type: 'UPDATE_USER_INFO',
      payload: { update: { name: 'Updated', bio: 'Hello' } },
    })

    expect(withInfo.user).toMatchObject({
      name: 'Updated',
      bio: 'Hello',
      profilePic: 'profile.png',
    })
    expect(withPicture.user.name).toBe('')
  })

  test('adds a message to the other participant thread', () => {
    const message = { participants: ['user-1', 'user-2'], content: 'Hello' }
    const next = reducer(
      { ...state, user: { ...state.user, id: 'user-1' } },
      { type: 'NEW_MESSAGE', payload: { message } }
    )

    expect(next.messages['user-2']).toEqual([message])
    expect(state.messages).toEqual({})
  })

  test('appends messages to an existing thread', () => {
    const previous = { content: 'First' }
    const message = { participants: ['user-1', 'user-2'], content: 'Second' }
    const next = reducer(
      {
        ...state,
        user: { ...state.user, id: 'user-1' },
        messages: { 'user-2': [previous] },
      },
      { type: 'NEW_MESSAGE', payload: { message } }
    )

    expect(next.messages['user-2']).toEqual([previous, message])
  })

  test('sets the current message thread', () => {
    const thread = { userId: 'user-2' }

    expect(reducer(state, { type: 'CURRENT_THREAD', payload: thread }).currentThread).toBe(thread)
  })

  test('adds a friend without creating duplicates', () => {
    const friend = { _id: 'user-2', name: 'Friend' }
    const once = reducer(state, { type: 'ADD_FRIEND', payload: friend })
    const twice = reducer(once, { type: 'ADD_FRIEND', payload: friend })

    expect(once.user.friends).toEqual([friend])
    expect(twice.user.friends).toEqual([friend])
    expect(state.user.friends).toEqual([])
  })

  test('removes a friend by ID', () => {
    const next = reducer(
      { ...state, user: { ...state.user, friends: [{ _id: 'user-2' }, { _id: 'user-3' }] } },
      { type: 'REMOVE_FRIEND', payload: 'user-2' }
    )

    expect(next.user.friends).toEqual([{ _id: 'user-3' }])
  })

  test('adds a friend request without creating duplicates', () => {
    const request = { _id: 'request-1' }
    const once = reducer(state, { type: 'ADD_FRIEND_REQUEST', payload: request })
    const twice = reducer(once, { type: 'ADD_FRIEND_REQUEST', payload: request })

    expect(twice.friendRequests).toEqual([request])
  })

  test('removes a friend request using string-normalized IDs', () => {
    const next = reducer(
      { ...state, friendRequests: [{ _id: 123 }, { _id: '456' }] },
      { type: 'REMOVE_FRIEND_REQUEST', payload: { _id: '123' } }
    )

    expect(next.friendRequests).toEqual([{ _id: '456' }])
  })

  test('handles friendship deletion across friends and requests', () => {
    const next = reducer(
      {
        ...state,
        user: {
          ...state.user,
          friends: [{ _id: 'user-2' }, { _id: 'user-3' }],
        },
        friendRequests: [{ _id: 'friendship-1' }, { _id: 'friendship-2' }],
      },
      {
        type: 'FRIENDSHIP_DELETED',
        payload: { userId: 'user-2', friendshipId: 'friendship-1' },
      }
    )

    expect(next.lastDeletedFriendshipId).toBe('friendship-1')
    expect(next.user.friends).toEqual([{ _id: 'user-3' }])
    expect(next.friendRequests).toEqual([{ _id: 'friendship-2' }])
  })

  test('returns an unchanged state for an unknown action', () => {
    const originalError = console.error
    console.error = jest.fn()

    try {
      const next = reducer(state, { type: 'UNKNOWN_ACTION', payload: null })
      expect(next).toEqual(state)
      expect(next).not.toBe(state)
      expect(console.error).toHaveBeenCalledTimes(1)
    } finally {
      console.error = originalError
    }
  })
})

import React, { useContext } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import Store, { CTX } from './Store'

describe('Store provider', () => {
  test('provides the initial state and reducer to its children', () => {
    function Consumer() {
      const [state, dispatch] = useContext(CTX)

      return (
        <div>
          <span data-testid="state">{JSON.stringify(state)}</span>
          <button onClick={() => dispatch({ type: 'AUTH_INITIALIZED' })}>Initialize</button>
        </div>
      )
    }

    render(
      <Store>
        <Consumer />
      </Store>
    )

    expect(JSON.parse(screen.getByTestId('state').textContent)).toEqual({
      messages: {},
      authModal: false,
      isLoggedIn: false,
      authInitialized: false,
      friendRequests: [],
      lastDeletedFriendshipId: null,
      currentThread: null,
      auth: { token: null },
      user: { name: '', displayEmail: '', id: null, friends: [] },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Initialize' }))

    expect(JSON.parse(screen.getByTestId('state').textContent).authInitialized).toBe(true)
  })
})
