import { Send } from '@mui/icons-material'
import { Box, Button, TextField, Typography } from '@mui/material'
import axios from 'axios'
import useClasses from 'customHooks/useClasses'
import React, { useState } from 'react'
import { toast } from 'react-toastify'

const styles = (theme) => ({
  form: {
    width: '100%',
    marginTop: '1.5rem',
    padding: '1.25rem',
    borderRadius: '8px',
    background: '#ddd',
  },
  input: {
    background: '#fff',
    borderRadius: '6px',
    '& .MuiOutlinedInput-root': {
      alignItems: 'flex-start',
    },
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
    marginTop: '.75rem',
    [theme.breakpoints.down('sm')]: {
      alignItems: 'stretch',
      flexDirection: 'column',
    },
  },
  counter: {
    color: theme.palette.text.secondary,
  },
  button: {
    color: '#fff',
    padding: '.65rem 1.25rem',
    backgroundColor: theme.palette.primary.main,
    '&:hover': {
      backgroundColor: theme.palette.primary.dark,
    },
  },
})

const CommentForm = ({ props: { postId, setComments, token } }) => {
  const [commentInput, setCommentInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const classes = useClasses(styles)

  const makeComment = async (e) => {
    e.preventDefault()

    const content = commentInput.trim()

    if (!content || content.length > 100 || submitting) return

    setSubmitting(true)

    try {
      const { data } = await axios.post(
        '/api/forum/comments',
        { content, postId },
        { headers: { 'x-auth-token': token } }
      )

      setComments((comments) => [...comments, data.comment])
      setCommentInput('')
    } catch ({ response }) {
      toast.error(response?.data?.message || 'Unable to add comment')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box component="form" onSubmit={makeComment} className={classes.form}>
      <Typography variant="h6" gutterBottom>
        Add a comment
      </Typography>

      <TextField
        className={classes.input}
        fullWidth
        multiline
        minRows={2}
        maxRows={5}
        placeholder="Write something..."
        value={commentInput}
        onChange={({ target: { value } }) => setCommentInput(value.slice(0, 100))}
        inputProps={{ maxLength: 100 }}
        size="small"
      />

      <Box className={classes.footer}>
        <Typography variant="caption" className={classes.counter}>
          {commentInput.length}/100 characters
        </Typography>

        <Button
          className={classes.button}
          type="submit"
          variant="contained"
          startIcon={<Send />}
          disabled={!commentInput.trim() || submitting}
        >
          Post comment
        </Button>
      </Box>
    </Box>
  )
}

export default CommentForm
