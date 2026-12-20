import axios from 'axios'
import { toast } from 'react-toastify'
import React, { useState, useEffect, useContext } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
    cursor: 'pointer',
    transition: 'background-color .2s ease, box-shadow .2s ease',
    '&:hover': {
      backgroundColor: '#d5e8fa',
      boxShadow: '0 3px 10px rgba(0, 0, 0, 0.12)',
    },
    '&:hover $authorName': {
      color: theme.palette.primary.main,
    },
    '&:hover $topicLink': {
      color: theme.palette.primary.main,
    },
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
    transition: 'color .2s ease',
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
    transition: 'color .2s ease',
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
  const navigate = useNavigate()

  const [posts, setPosts] = useState([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)

  const handlePostCreated = (post) => {
    setPosts((current) => [post, ...current].slice(0, 20))
    setPages((current) => Math.max(current, Math.ceil((current * 20 + 1) / 20)))
    setPage(1)
  }

  const openTopic = (postId) => navigate(`/forum/${postId}`)

  const handleTopicKeyDown = (event, postId) => {
    if (event.target.closest('a')) return

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openTopic(postId)
    }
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
        <Card
          className={classes.topic}
          key={post._id}
          onClick={(event) => {
            if (!event.target.closest('a')) openTopic(post._id)
          }}
          onKeyDown={(event) => handleTopicKeyDown(event, post._id)}
          role="link"
          tabIndex={0}
          aria-label={`Open topic: ${post.title}`}
        >
          <div className={classes.author}>
            <Link
              to={`/profile/${post.author._id}`}
              onClick={(event) => event.stopPropagation()}
            >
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
              onClick={(event) => event.stopPropagation()}
              className={classes.authorName}
            >
              {post.author.name}
            </Typography>
          </div>

          <Typography variant="h5" className={classes.title}>
            <span className={classes.topicLink}>
              {post.title}
            </span>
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
