import axios from 'axios'
import useClasses from 'customHooks/useClasses'
import React, { useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'

import Message from './Message'

const styles = () => ({
  thread: {
    flex: 1,
    minHeight: 0,
    padding: '16px',
    overflowY: 'auto',
    overflowX: 'hidden',
  },
})

const MessageBox = ({ props: { currentThread, token, socket, userId } }) => {
  const [thread, setThread] = useState([])
  const classes = useClasses(styles)
  const scrollRef = useRef()

  const handleNewMessage = (message) => {
    if (message.sender._id === currentThread || message.receiver === currentThread) {
      setThread((t) => [...t, message])
    }
  }

  useEffect(() => {
    if (socket) socket.off('chat-message')
    socket.on('chat-message', (message) => handleNewMessage(message))
    return () => {
      if (socket) socket.off('chat-message')
    }
  }, [currentThread])

  useEffect(() => {
    let subscribed = true
    if (!currentThread || !token) return setThread([])

    axios
      .get(`/api/messages/${currentThread}`, { headers: { 'x-auth-token': token } })
      .then(({ data: { messages } }) => {
        if (messages && Array.isArray(messages) && subscribed) setThread(messages)
      })
      .catch(({ response }) => toast.error(response?.data?.message))

    return () => (subscribed = false)
  }, [currentThread, token])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollIntoView({ behavior: 'smooth' })
  }, [thread, currentThread])

  return (
    <div className={classes.thread}>
      {thread.map((message) => (
        <Message key={message._id} props={{ message, userId }} />
      ))}
      <div ref={scrollRef} />
    </div>
  )
}

export default MessageBox
