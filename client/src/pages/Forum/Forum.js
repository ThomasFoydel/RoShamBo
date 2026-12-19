import axios from 'axios'
import { toast } from 'react-toastify'
import React, { useState, useEffect, useContext } from 'react'
import { Link } from 'react-router-dom'
import { Avatar, Card, Typography, Pagination } from '@mui/material'
import useClasses from 'customHooks/useClasses'
import PostForm from './components/PostForm'
import { CTX } from 'context/Store'

const styles = (theme) => ({
  forum: {
    margin: '5rem auto',
    paddingBottom: '5rem',
    width: '90%',
    maxWidth: '1100px',
  },
  topic: {
    margin: '1.5rem 0',
    padding: '1.5rem',
    background: '#eee',
    color: theme.palette.primary.dark,
  },
  author: {
    display: 'flex',
    alignItems: 'center',
    gap: '.75rem',
    marginBottom: '1rem',
  },
  avatar: {
    background: theme.palette.primary.dark,
  },
  authorName: {
    color: theme.palette.primary.dark,
    textDecoration: 'none',
  },
  title: {
    fontSize: '1.8rem',
    fontWeight: 'bold',
    marginBottom: '.75rem',
    overflowWrap: 'break-word',
  },
  topicLink: {
    color: theme.palette.primary.dark,
    textDecoration: 'none',
    '&:hover': {
      color: theme.palette.primary.main,
    },
  },
  preview: {
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  },
  pagination: {
    display: 'flex',
    justifyContent: 'center',
    marginTop: '2rem',
  },
})

const Forum = () => {
  const [appState] = useContext(CTX)
  const { token } = appState.auth
  const { isLoggedIn } = appState
  const classes = useClasses(styles)

  const [posts, setPosts] = useState([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)

  const handlePostCreated = (post) => {
    setPosts((current) => [post, ...current].slice(0, 20))
    setPages((current) => Math.max(current, Math.ceil((current * 20 + 1) / 20)))
    setPage(1)
  }

  useEffect(() => {
    let subscribed = true

    axios
      .get(`/api/forum/posts?page=${page}&limit=20`)
      .then(({ data }) => {
        if (!subscribed) return
        setPosts(data.posts || [])
        setPages(data.pagination?.pages || 1)
      })
      .catch(({ response }) => {
        if (subscribed) toast.error(response?.data?.message || 'Unable to load topics')
      })

    return () => {
      subscribed = false
    }
  }, [page, token])

  return (
    <div className={classes.forum}>
      {isLoggedIn && <PostForm props={{ onPostCreated: handlePostCreated, token }} />}

      {posts.map((post) => (
        <Card className={classes.topic} key={post._id}>
          <div className={classes.author}>
            <Link to={`/profile/${post.author._id}`}>
              <Avatar
                className={classes.avatar}
                src={`/api/images/${post.author.profilePic}`}
              >
                {post.author.name?.[0]?.toUpperCase()}
              </Avatar>
            </Link>
            <Typography
              component={Link}
              to={`/profile/${post.author._id}`}
              className={classes.authorName}
            >
              {post.author.name}
            </Typography>
          </div>

          <Typography variant="h5" className={classes.title}>
            <Link to={`/forum/${post._id}`} className={classes.topicLink}>
              {post.title}
            </Link>
          </Typography>

        </Card>
      ))}

      {pages > 1 && (
        <div className={classes.pagination}>
          <Pagination
            count={pages}
            page={page}
            onChange={(_, value) => setPage(value)}
            color="primary"
            sx={{
              '& .MuiPaginationItem-root': {
                color: 'text.primary',
              },
              '& .MuiPaginationItem-root.Mui-selected': {
                color: 'primary.contrastText',
              },
            }}
          />
        </div>
      )}
    </div>
  )
}

export default Forum
