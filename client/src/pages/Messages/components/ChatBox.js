import axios from 'axios'
import { toast } from 'react-toastify'
import React, { useState } from 'react'
import { Grid, Input, Button } from '@mui/material'
import useClasses from 'customHooks/useClasses'

const styles = (theme) => ({
  chatbox: {
    padding: '.5em',
    gap: '.75rem',
    flexShrink: 0,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: 'white',
    padding: '.35rem .75rem',
    border: '1px solid rgba(255,255,255,0.2)',
    borderRadius: '8px',
    transition: 'border-color 0.2s ease',
    '&:before, &:after': {
      display: 'none',
    },
    '&:hover': {
      borderColor: 'rgba(255,255,255,0.4)',
    },
    '&.Mui-focused': {
      borderColor: theme.palette.primary.light,
    },
  },
  sendBtn: {
    color: 'white',
    minWidth: '72px',
    minHeight: '40px',
    borderRadius: '8px',
    background: theme.palette.primary.main,
    '&:hover': {
      background: theme.palette.primary.dark,
    },
  },
})

const ChatBox = ({ props: { token, currentThread } }) => {
  const [inputValue, setInputValue] = useState('')
  const classes = useClasses(styles)

  const sendMessage = (e) => {
    e.preventDefault()
    if (!token || !inputValue) return
    axios
      .post(
        '/api/messages',
        { receiver: currentThread, content: inputValue },
        { headers: { 'x-auth-token': token } }
      )
      .then(() => setInputValue(''))
      .catch(({ response }) => toast.error(response?.data?.message))
  }

  const handleChange = ({ target: { value } }) => setInputValue(value)

  return (
    <form onSubmit={sendMessage}>
      <Grid
        container
        wrap="nowrap"
        direction="row"
        alignItems="center"
        className={classes.chatbox}
      >
        <Grid
          item
          component={Input}
          value={inputValue}
          onChange={handleChange}
          className={classes.input}
        />
        <Grid item component={Button} className={classes.sendBtn} type="submit">
          send
        </Grid>
      </Grid>
    </form>
  )
}

export default ChatBox
