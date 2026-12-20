import axios from 'axios'
import { toast } from 'react-toastify'
import { Link } from 'react-router-dom'
import { Avatar, Typography, Grid } from '@mui/material'
import React, { useState, useEffect, useContext } from 'react'
import AppPagination from 'components/AppPagination/AppPagination'
import useClasses from 'customHooks/useClasses'
import { CTX } from 'context/Store'

const FRIENDS_PER_PAGE = 5

const styles = (theme) => ({
  battleFriends: {
    ...theme.centerHorizontal,
    width: '90%',
    maxWidth: '55rem',
    minHeight: '400px',
    padding: '2rem 0',
    color: 'white',
    alignContent: 'flex-start',
  },
  heading: {
    width: '100%',
    textAlign: 'center',
    marginBottom: '2rem',
  },
  title: {
    fontSize: '2rem',
    fontWeight: 'bold',
    [theme.breakpoints.down('sm')]: {
      fontSize: '1.6rem',
    },
  },
  subtitle: {
    color: 'rgba(255,255,255,0.65)',
    marginTop: '.4rem',
  },
  friendList: {
    width: '100%',
  },
  friendLink: {
    display: 'block',
    color: 'inherit',
    textDecoration: 'none',
  },
  friend: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '.85rem',
    padding: '.85rem 1rem',
    margin: '.4rem 0',
    borderRadius: '8px',
    background: 'rgba(0,0,0,0.3)',
    transition: 'background 0.2s ease',
    '&:hover': {
      background: 'rgba(0,0,0,0.5)',
      '& $friendName': {
        color: theme.palette.primary.light,
      },
    },
  },
  friendPic: {
    width: '42px',
    height: '42px',
    flexShrink: 0,
    color: 'white',
    background: theme.palette.primary.main,
  },
  friendName: {
    fontSize: '1.1rem',
    fontWeight: 'bold',
    transition: 'color 0.2s ease',
    [theme.breakpoints.down('sm')]: {
      fontSize: '1rem',
    },
  },
  pagination: {
    display: 'flex',
    justifyContent: 'center',
    width: '100%',
    marginTop: '1.5rem',
  },
  noFriends: {
    width: '100%',
    padding: '2rem 1rem',
    textAlign: 'center',
    color: 'rgba(255,255,255,0.8)',
    a: {
      color: theme.palette.primary.light,
      fontWeight: 'bold',
      textDecoration: 'none',
      '&:hover': {
        color: theme.palette.primary.main,
        textDecoration: 'underline',
      },
    },
  },
})

const BattleFriends = () => {
  const [fetchCompleted, setFetchCompleted] = useState(false)
  const [friendlist, setFriendlist] = useState([])
  const [page, setPage] = useState(1)
  const [{ auth, user }] = useContext(CTX)
  const classes = useClasses(styles)
  const { token } = auth
  const { id } = user

  useEffect(() => {
    if (!token) return

    const fetchFriends = async () => {
      try {
        const { data } = await axios.get('/api/user/friendships', {
          headers: { 'x-auth-token': token },
        })
        setFriendlist(data.friendships || [])
      } catch ({ response }) {
        toast.error(response?.data?.message || 'Unable to load friends')
      }
      setFetchCompleted(true)
    }

    fetchFriends()
  }, [token])

  const pages = Math.ceil(friendlist.length / FRIENDS_PER_PAGE)
  const visibleFriends = friendlist.slice(
    (page - 1) * FRIENDS_PER_PAGE,
    page * FRIENDS_PER_PAGE
  )

  return (
    <Grid container justifyContent="center" className={classes.battleFriends}>
      <Grid item xs={12} className={classes.heading}>
        <Typography className={classes.title}>Battle a Friend</Typography>
        <Typography className={classes.subtitle}>
          Choose a friend to challenge to a match.
        </Typography>
      </Grid>
      {fetchCompleted && friendlist.length === 0 && (
        <div className={classes.noFriends}>
          <Typography>You don't have any friends yet.</Typography>
          <Typography>
            Meet some new people in the <Link to="/forum">Forum</Link>.
          </Typography>
          <Typography>
            Or battle <Link to="/battle/computer">the computer</Link> or a{' '}
            <Link to="/battle/random">random user</Link>.
          </Typography>
        </div>
      )}
      <Grid item xs={12} className={classes.friendList}>
        {visibleFriends.map(({ _id, receiver, sender }) => (
          <Friend
            key={_id}
            friend={sender._id === id ? receiver : sender}
            friendshipId={_id}
          />
        ))}
      </Grid>
      {pages > 1 && (
        <AppPagination
          count={pages}
          page={page}
          onChange={setPage}
          className={classes.pagination}
        />
      )}
    </Grid>
  )
}

const Friend = ({ friend, friendshipId }) => {
  const classes = useClasses(styles)

  return (
    <Link to={`/friendbattle/${friendshipId}`} className={classes.friendLink}>
      <div className={classes.friend}>
        <Avatar
          className={classes.friendPic}
          src={friend.profilePic ? `/api/images/${friend.profilePic}` : undefined}
        >
          {friend.name && !friend.profilePic && friend.name[0].toUpperCase()}
        </Avatar>
        <Typography className={classes.friendName}>{friend.name}</Typography>
      </div>
    </Link>
  )
}

export default BattleFriends
