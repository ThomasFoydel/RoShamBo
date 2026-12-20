import { createContext, useReducer } from 'react'

const CTX = createContext()

export { CTX }

export function reducer(state, action) {
  const { payload, type } = action
  const { user, token, profilePic, message, update, remember, friendRequests } = payload || {}

  switch (type) {
    case 'LOGIN':
      localStorage.setItem('roshambo-token', token)
      localStorage.setItem('remember', !!remember)
      return {
        ...state,
        authInitialized: true,
        friendRequests: friendRequests || [],
        lastDeletedFriendshipId: null,
        auth: { token },
        isLoggedIn: true,
        authModal: false,
        messages: user.messages,
        user: { ...user, id: user._id, friends: user.friends || [] },
      }

    case 'LOGOUT':
      localStorage.removeItem('roshambo-token')
      localStorage.removeItem('remember')
      if (window.FB) window.FB.logout()
      return {
        ...state,
        isLoggedIn: false,
        authInitialized: true,
        friendRequests: [],
        lastDeletedFriendshipId: null,
        auth: { token: null },
        user: { name: '', displayEmail: '' },
      }

    case 'AUTH_INITIALIZED':
      return { ...state, authInitialized: true }

    case 'AUTH_MODAL':
      return { ...state, authModal: payload }

    case 'CHANGE_PROFILE_PIC':
      return {
        ...state,
        user: { ...state.user, profilePic },
      }

    case 'UPDATE_USER_INFO':
      return { ...state, user: { ...state.user, ...update } }

    case 'NEW_MESSAGE': {
      const copy = { ...state.messages }
      const other = message.participants.find((p) => p !== state.user.id)
      const thread = copy[other]
      const updatedThread = thread ? [...thread, message] : [message]
      return { ...state, messages: { ...copy, [other]: updatedThread } }
    }

    case 'CURRENT_THREAD':
      return { ...state, currentThread: payload }

    case 'ADD_FRIEND':
      return {
        ...state,
        user: {
          ...state.user,
          friends: (state.user.friends || []).some((friend) => friend._id === payload._id)
            ? (state.user.friends || [])
            : [...(state.user.friends || []), payload],
        },
      }

    case 'REMOVE_FRIEND':
      return {
        ...state,
        user: {
          ...state.user,
          friends: (state.user.friends || []).filter((friend) => friend._id !== payload),
        },
      }

    case 'ADD_FRIEND_REQUEST':
      return {
        ...state,
        friendRequests: (state.friendRequests || []).some((request) => request._id === payload._id)
          ? state.friendRequests
          : [...state.friendRequests, payload],
      }

    case 'REMOVE_FRIEND_REQUEST':
      return {
        ...state,
        friendRequests: (state.friendRequests || []).filter(
          (request) => String(request._id) !== String(payload._id)
        ),
      }

    case 'FRIENDSHIP_DELETED':
      return {
        ...state,
        lastDeletedFriendshipId: payload.friendshipId,
        user: {
          ...state.user,
          friends: (state.user.friends || []).filter(
            (friend) => String(friend._id) !== String(payload.userId)
          ),
        },
        friendRequests: (state.friendRequests || []).filter(
          (request) => String(request._id) !== String(payload.friendshipId)
        ),
      }

    default:
      console.error(`REDUCER ERROR. TYPE: ${type}, PAYLOAD:${payload}`)
      return { ...state }
  }
}

export default function Store(props) {
  const stateHook = useReducer(reducer, {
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

  return <CTX.Provider value={stateHook}>{props.children}</CTX.Provider>
}
