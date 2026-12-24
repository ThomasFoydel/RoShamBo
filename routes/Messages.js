const express = require('express')
const defaultAuth = require('../middleware/auth')

const createMessageRouter = ({ API, users, auth = defaultAuth }) => {
  const router = express.Router()

  router.get('/:friendId', auth, async (req, res) => {
    const { userId } = req.tokenUser
    const { friendId } = req.params

    try {
      const messages = await API.message.findByUsers(userId, friendId)
      return res.status(200).send({ status: 'success', message: 'Messages found', messages })
    } catch (err) {
      return res
        .status(500)
        .send({ status: 'error', message: 'Database is down, we are working to fix this' })
    }
  })

  router.post('/', auth, async (req, res) => {
    const { receiver, content } = req.body || {}

    if (!receiver || typeof receiver !== 'string' || !content || typeof content !== 'string') {
      return res.status(400).send({ status: 'error', message: 'Receiver and content are required' })
    }

    if (content.length > 500) {
      return res
        .status(400)
        .send({ status: 'error', message: 'Content cannot exceed 500 characters' })
    }

    const sender = req.tokenUser.userId

    try {
      const message = await API.message.create(sender, receiver, content)
      const io = req.app.get('socketio')

      if (users[receiver]) {
        io.to(users[receiver]).emit('chat-message-notification', message)
        io.to(users[receiver]).emit('chat-message', message)
      }

      if (users[sender]) io.to(users[sender]).emit('chat-message', message)

      return res
        .status(201)
        .send({ status: 'success', message: 'Message sent', messageData: message })
    } catch (err) {
      return res
        .status(500)
        .send({ status: 'error', message: 'Database is down, we are working to fix this' })
    }
  })

  return router
}

module.exports = createMessageRouter
