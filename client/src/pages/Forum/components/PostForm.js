import axios from 'axios'
import { toast } from 'react-toastify'
import React, { useState } from 'react'
import {
  Box,
  Button,
  Collapse,
  IconButton,
  TextField,
  Typography,
} from '@mui/material'
import { Add, Close, Send } from '@mui/icons-material'
import useClasses from 'customHooks/useClasses'

const styles = (theme) => ({
  container: {
    marginBottom: '2rem',
    borderRadius: '8px',
    overflow: 'hidden',
    background: '#ddd',
    color: theme.palette.primary.dark,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '1.25rem 1.5rem',
    cursor: 'pointer',
    transition: 'background .2s ease',
    '&:hover': {
      background: '#d2d2d2',
    },
  },
  form: {
    padding: '0 1.5rem 1.5rem',
  },
  input: {
    marginTop: '1rem',
    background: '#fff',
    borderRadius: '6px',
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
    marginTop: '1rem',
    [theme.breakpoints.down('sm')]: {
      alignItems: 'stretch',
      flexDirection: 'column',
    },
  },
  counter: {
    color: theme.palette.text.secondary,
  },
  submit: {
    color: '#fff',
    padding: '.7rem 1.5rem',
    background: theme.palette.primary.main,
    '&:hover': {
      background: theme.palette.primary.dark,
    },
  },
})

const initialState = { title: '', content: '' }

const PostForm = ({ props: { onPostCreated, token } }) => {
  const [form, setForm] = useState(initialState)
  const [expanded, setExpanded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [headerHovered, setHeaderHovered] = useState(false)
  const classes = useClasses(styles)

  const toggleExpanded = () => setExpanded((current) => !current)

  const handleHeaderKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleExpanded()
    }
  }

  const makePost = async (e) => {
    e.preventDefault()

    const title = form.title.trim()
    const content = form.content.trim()

    if (!title || !content) {
      return toast.error('Please enter a title and description')
    }

    if (title.length >= 20) {
      return toast.error('Title must be fewer than 20 characters')
    }

    if (content.length >= 1000) {
      return toast.error('Post content must be fewer than 1000 characters')
    }

    if (submitting) return

    setSubmitting(true)

    try {
      const { data } = await axios.post(
        '/api/forum/posts',
        { title, content },
        { headers: { 'x-auth-token': token } }
      )

      onPostCreated(data.post)
      setForm(initialState)
      setExpanded(false)
      toast.success('Topic created')
    } catch ({ response }) {
      toast.error(response?.data?.message || 'Unable to create topic')
    } finally {
      setSubmitting(false)
    }
  }

  const handleChange = ({ target: { id, value } }) =>
    setForm((current) => ({ ...current, [id]: value }))

  return (
    <Box className={classes.container}>
      <Box
        className={classes.header}
        onClick={toggleExpanded}
        onKeyDown={handleHeaderKeyDown}
        onMouseEnter={() => setHeaderHovered(true)}
        onMouseLeave={() => setHeaderHovered(false)}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
      >
        <Box>
          <Typography variant="h6" fontWeight="bold">
            Start a discussion
          </Typography>
          <Typography variant="body2">
            Have something to talk about?
          </Typography>
        </Box>

        <IconButton
          sx={{
            color: '#fff',
            backgroundColor: headerHovered ? 'primary.dark' : 'primary.main',
            transform: headerHovered ? 'scale(1.08)' : 'scale(1)',
            transition: 'background-color .2s ease, transform .2s ease',
            '&:hover': {
              backgroundColor: 'primary.dark',
            },
          }}
          aria-label={expanded ? 'Close topic form' : 'Create a topic'}
          tabIndex={-1}
          disableRipple
        >
          {expanded ? <Close /> : <Add />}
        </IconButton>
      </Box>

      <Collapse in={expanded}>
        <Box component="form" onSubmit={makePost} className={classes.form}>
          <TextField
            id="title"
            label="Topic title"
            placeholder="Give your topic a short title"
            value={form.title}
            onChange={handleChange}
            fullWidth
            required
            size="small"
            inputProps={{ maxLength: 19 }}
            className={classes.input}
          />

          <TextField
            id="content"
            label="What's on your mind?"
            placeholder="Share your thoughts with the community..."
            value={form.content}
            onChange={handleChange}
            fullWidth
            required
            multiline
            minRows={5}
            maxRows={12}
            inputProps={{ maxLength: 999 }}
            className={classes.input}
          />

          <Box className={classes.footer}>
            <Typography variant="caption" className={classes.counter}>
              Title: {form.title.length}/19 · Content: {form.content.length}/999
            </Typography>

            <Button
              type="submit"
              variant="contained"
              className={classes.submit}
              startIcon={<Send />}
              disabled={
                !form.title.trim() ||
                !form.content.trim() ||
                submitting
              }
            >
              Create topic
            </Button>
          </Box>
        </Box>
      </Collapse>
    </Box>
  )
}

export default PostForm
