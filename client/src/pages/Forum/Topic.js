import axios from 'axios'
import { toast } from 'react-toastify'
import React, { useState, useEffect, useContext } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, Pagination } from '@mui/material'
import useClasses from 'customHooks/useClasses'
import ConfirmationDialog from 'components/ConfirmationDialog'
import Post from './components/Post'
import { CTX } from 'context/Store'

const styles = (theme) => ({
  forum: {
    margin: '5rem auto',
    paddingBottom: '5rem',
    width: '90%',
    maxWidth: '1100px',
  },
  post: {
    padding: '2rem',
    background: '#eee',
    color: theme.palette.primary.dark,
  },
  postAvatar: {
    marginRight: '1rem',
  },
  authorName: {
    color: theme.palette.primary.dark,
    textDecoration: 'none',
  },
  postTitle: {
    fontSize: '1.8rem',
    fontWeight: 'bold',
    margin: '1.5rem 0',
    overflowWrap: 'break-word',
  },
  postContent: {
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  },
  comments: {
    marginTop: '2rem',
  },
  comment: {
    position: 'relative',
    padding: '1rem',
    borderTop: '1px solid #ccc',
  },
  commentAvatar: {
    marginRight: '1rem',
  },
  commentAuthor: {
    color: theme.palette.primary.dark,
  },
  commentContent: {
    marginTop: '.5rem',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  },
  deleteBtn: {
    marginLeft: 'auto',
  },
  deleteCommentBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
  },
  pagination: {
    display: 'flex',
    justifyContent: 'center',
    marginTop: '2rem',
  },
})

const Topic = () => {
  const [appState] = useContext(CTX)
  const { token } = appState.auth
  const { id: userId } = appState.user
  const { isLoggedIn } = appState
  const { postId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const classes = useClasses(styles)

  const [post, setPost] = useState(null)
  const [comments, setComments] = useState([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [confirmation, setConfirmation] = useState(null)

  useEffect(() => {
    let subscribed = true

    setPost(null)
    axios
      .get(`/api/forum/posts/${postId}`)
      .then(({ data }) => {
        if (subscribed) setPost(data.post)
      })
      .catch(({ response }) => {
        if (subscribed) {
          toast.error(response?.data?.message || 'Unable to load topic')
          navigate(location.state?.returnTo || '/forum')
        }
      })

    return () => {
      subscribed = false
    }
  }, [postId, navigate])

  useEffect(() => {
    let subscribed = true

    axios
      .get(`/api/forum/posts/${postId}/comments?page=${page}&limit=20`)
      .then(({ data }) => {
        if (!subscribed) return
        setComments(data.comments || [])
        setPages(data.pagination?.pages || 1)
        setTotal(data.pagination?.total || 0)
      })
      .catch(({ response }) => {
        if (subscribed) toast.error(response?.data?.message || 'Unable to load comments')
      })

    return () => {
      subscribed = false
    }
  }, [postId, page])

  const deletePost = async (id) => {
    try {
      await axios.delete(`/api/forum/posts/${id}`, {
        headers: { 'x-auth-token': token },
      })
      toast.success('Topic deleted')
      navigate(location.state?.returnTo || '/forum')
    } catch ({ response }) {
      toast.error(response?.data?.message || 'Unable to delete topic')
    }
  }

  const deleteComment = async (commentId) => {
    try {
      await axios.delete(`/api/forum/comments/${commentId}`, {
        headers: { 'x-auth-token': token },
      })

      const updatedComments = comments.filter((comment) => comment._id !== commentId)

      if (updatedComments.length === 0 && page > 1) {
        setPage((current) => current - 1)
      } else {
        setComments(updatedComments)
      }

      setTotal((current) => Math.max(0, current - 1))
      setPages(Math.max(1, Math.ceil((total - 1) / 20)))
    } catch ({ response }) {
      toast.error(response?.data?.message || 'Unable to delete comment')
    }
  }

  const requestDeletePost = (id) => {
    setConfirmation({
      title: 'Delete topic?',
      message: 'This will permanently delete this topic and its comments.',
      confirmText: 'Delete topic',
      onConfirm: () => deletePost(id),
    })
  }

  const requestDeleteComment = (commentId) => {
    setConfirmation({
      title: 'Delete comment?',
      message: 'This comment will be permanently deleted.',
      confirmText: 'Delete comment',
      onConfirm: () => deleteComment(commentId),
    })
  }

  const handleCommentChange = (update) => {
    setComments((current) =>
      typeof update === 'function' ? update(current) : update
    )
    setTotal((current) => {
      const nextTotal = current + 1
      setPages(Math.max(1, Math.ceil(nextTotal / 20)))
      return nextTotal
    })
  }

  if (!post) return null

  return (
    <div className={classes.forum}>
      <Button onClick={() => navigate('/forum')}>Back to topics</Button>
      <Post
        props={{
          post: { ...post, comments },
          setComments: handleCommentChange,
          token,
          userId,
          deletePost: requestDeletePost,
          deleteComment: requestDeleteComment,
          isLoggedIn,
          classes,
        }}
      />

      {pages > 1 && (
        <div className={classes.pagination}>
          <Pagination
            count={pages}
            page={page}
            onChange={(_, value) => setPage(value)}
            color="primary"
          />
        </div>
      )}

      <ConfirmationDialog
        open={!!confirmation}
        title={confirmation?.title}
        message={confirmation?.message}
        confirmText={confirmation?.confirmText}
        onClose={() => setConfirmation(null)}
        onConfirm={() => {
          const action = confirmation?.onConfirm
          setConfirmation(null)
          action?.()
        }}
      />
    </div>
  )
}

export default Topic
