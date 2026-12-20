import axios from 'axios'
import { toast } from 'react-toastify'
import React, { useContext, useEffect, useState } from 'react'
import AppPagination from 'components/AppPagination/AppPagination'
import ConfirmationDialog from 'components/ConfirmationDialog'
import FriendRequest from './components/FriendRequest'
import useClasses from 'customHooks/useClasses'
import { CTX } from 'context/Store'

const REQUESTS_PER_PAGE = 5

const styles = (theme) => ({
  friendRequests: {
    ...theme.centerHorizontal,
    width: '100%',
    textAlign: 'center',
    padding: '2rem 1rem',
    position: 'relative',
    zIndex: 1,
  },
  friendRequest: {
    width: '100%',
    maxWidth: '32rem',
    boxSizing: 'border-box',
    padding: '1rem 1.25rem',
    display: 'flex',
    margin: '.75rem auto',
    borderRadius: '8px',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
    color: theme.palette.text.primary,
    background: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    boxShadow: theme.shadows[2],
    transition: 'box-shadow 0.2s ease',
    '&:hover': {
      boxShadow: theme.shadows[4],
    },
  },
  name: {
    fontSize: '1.1rem',
    fontWeight: 600,
    color: theme.palette.text.primary,
    flex: 1,
    textAlign: 'left',
    overflowWrap: 'anywhere',
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    gap: '.5rem',
    flexShrink: 0,
  },
  acceptBtn: {
    color: theme.palette.getContrastText(theme.palette.primary.main),
    background: theme.palette.primary.main,
    '&:hover': {
      background: theme.palette.primary.dark,
    },
  },
  rejectBtn: {
    color: theme.palette.text.primary,
    border: `1px solid ${theme.palette.divider}`,
    '&:hover': {
      background: theme.palette.action.hover,
    },
  },
  pagination: {
    display: 'flex',
    justifyContent: 'center',
    marginTop: '1.5rem',
  },
})

const FriendRequests = () => {
  const [{ auth, friendRequests }, updateState] = useContext(CTX)
  const { token } = auth
  const classes = useClasses(styles)
  const [page, setPage] = useState(1)
  const [requestToReject, setRequestToReject] = useState(null)

  const displayedRequests = friendRequests
  const pageCount = Math.ceil(displayedRequests.length / REQUESTS_PER_PAGE)
  const startIndex = (page - 1) * REQUESTS_PER_PAGE
  const visibleRequests = displayedRequests.slice(
    startIndex,
    startIndex + REQUESTS_PER_PAGE
  )

  useEffect(() => {
    setPage(1)
  }, [friendRequests.length])

  const accept = (friendshipId) => {
    axios
      .put(
        '/api/user/friendships',
        { friendshipId, accept: true },
        { headers: { 'x-auth-token': token } }
      )
      .then(({ data: { newFriend } }) => {
        toast.success('Friend request accepted')
        updateState({ type: 'REMOVE_FRIEND_REQUEST', payload: { _id: friendshipId } })
        updateState({ type: 'ADD_FRIEND', payload: newFriend })
      })
      .catch(({ response }) => toast.error(response?.data?.message))
  }

  const reject = (friendId, friendshipId) => {
    axios
      .delete(`/api/user/friendships/${friendId}`, { headers: { 'x-auth-token': token } })
      .then(() => {
        updateState({ type: 'REMOVE_FRIEND_REQUEST', payload: { _id: friendshipId } })
        toast.success('Friend request rejected')
      })
      .catch(({ response }) => toast.error(response?.data?.message))
  }

  const confirmReject = () => {
    if (!requestToReject) return

    reject(requestToReject.friendId, requestToReject.friendshipId)
    setRequestToReject(null)
  }

  return (
    <div className={classes.friendRequests}>
      <h3>
        {displayedRequests.length === 0
          ? 'No Pending Friend Requests'
          : 'Friend Requests'}
      </h3>
      {visibleRequests.map((request) => (
        <FriendRequest
          key={request._id}
          props={{
            request,
            reject: () =>
              setRequestToReject({
                friendId: request.sender._id,
                friendshipId: request._id,
              }),
            accept,
            classes,
          }}
        />
      ))}
      <AppPagination
        count={pageCount}
        page={page}
        onChange={setPage}
        className={classes.pagination}
      />
      <ConfirmationDialog
        open={Boolean(requestToReject)}
        title="Reject Friend Request"
        message="Are you sure you want to reject this friend request?"
        confirmText="Reject Request"
        onConfirm={confirmReject}
        onClose={() => setRequestToReject(null)}
      />
    </div>
  )
}

export default FriendRequests
