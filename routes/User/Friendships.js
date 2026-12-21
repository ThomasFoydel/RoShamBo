const express = require('express')
const API = require('../../db/API')
const auth = require('../../middleware/auth')

const router = express.Router()

router.post('/', auth, async (req, res) => {
  try {
    const sender = req.tokenUser.userId
    const receiver = req.body.id
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidPattern.test(sender) || !uuidPattern.test(receiver)) {
      return res.status(400).send({ status: 'error', message: 'Invalid ID(s)' })
    }
    if (sender === receiver) {
      return res
        .status(400)
        .send({ status: 'error', message: 'Cannot send a friend request to yourself' })
    }
    const senderId = sender
    const receiverId = receiver

    const { users } = require('../..')
    const io = req.app.get('socketio')
    const user = await API.user.findById(sender)

    const existingFriendship = await API.friendship.findByUsers(senderId, receiverId)
    if (existingFriendship?.status === 'pending') {
      if (existingFriendship.receiver._id !== sender) {
        return res.status(409).send({ status: 'error', message: 'Friend request already sent' })
      }

      const acceptedFriendship = await API.friendship.accept(existingFriendship._id)

      const originalSenderId = existingFriendship.sender._id
      const originalSenderSocket = users[originalSenderId]

      if (originalSenderSocket) {
        io.to(originalSenderSocket).emit('friendrequest-accepted', user)
      }

      return res.status(200).send({
        status: 'success',
        message: 'Friend request accepted',
        newFriend: await API.user.findById(originalSenderId),
        friendship: acceptedFriendship,
      })
    }
    if (existingFriendship?.status === 'accepted') {
      return res.status(404).send({ status: 'error', message: 'Already friends' })
    }

    const receiverSocket = users[receiverId]
    const newFriendRequest = await API.friendship.create(senderId, receiverId)
    if (receiverSocket) {
      io.to(receiverSocket).emit('new-friendrequest', { user, friendRequest: newFriendRequest })
    }
    return res
      .status(201)
      .send({ status: 'success', message: 'Friend request sent', newFriendRequest })
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).send({ status: 'error', message: 'Friend request already exists' })
    }
    return res.status(500).send({ status: 'error', message: 'Friend request creation failed' })
  }
})

router.put('/', auth, async (req, res) => {
  const { userId } = req.tokenUser
  const { friendshipId, accept } = req.body
  try {
    const friendrequest = await API.friendship.findById(friendshipId)
    if (!friendrequest) {
      return res.status(404).send({ status: 'error', message: 'Friend request not found' })
    }

    if (friendrequest.receiver._id !== userId) {
      return res.status(401).send({ status: 'error', message: 'Not authorized' })
    }

    if (friendrequest.status !== 'pending') {
      return res
        .status(409)
        .send({ status: 'error', message: 'Friend request is no longer pending' })
    }

    const updatedFriendship = await API.friendship[accept ? 'accept' : 'reject'](friendshipId)
    if (!updatedFriendship) {
      return res
        .status(409)
        .send({ status: 'error', message: 'Friend request is no longer pending' })
    }

    const sender = await API.user.findById(friendrequest.sender._id)

    if (accept) {
      const { users } = require('../..')
      const newFriendId = friendrequest.sender._id
      const newFriendSocket = users[newFriendId]
      if (newFriendSocket) {
        const io = req.app.get('socketio')
        const user = await API.user.findById(userId)
        io.to(newFriendSocket).emit('friendrequest-accepted', user)
      }
    }

    return res.status(200).send({
      status: 'success',
      newFriend: sender,
      message: `Friend request ${accept ? 'accepted' : 'rejected'}`,
    })
  } catch (err) {
    res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.get('/requests', auth, async (req, res) => {
  try {
    const { userId } = req.tokenUser
    const friendRequests = await API.friendship.findPending(userId)
    if (!friendRequests) {
      return res.status(404).send({ status: 'error', message: 'Friend requests not found' })
    }
    return res
      .status(200)
      .send({ status: 'success', message: 'Friend request fetch successful', friendRequests })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.get('/', auth, async ({ tokenUser: { userId } }, res) => {
  try {
    const friendships = await API.friendship.findFriendlist(userId)
    if (!friendships) {
      return res.status(404).send({ status: 'error', message: 'Friendships not found' })
    }
    return res.status(200).send({ status: 'success', message: 'Friendships found', friendships })
  } catch (err) {
    res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.delete(
  '/:friendId',
  auth,
  async ({ app, tokenUser: { userId }, params: { friendId } }, res) => {
    try {
      const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      if (!uuidPattern.test(friendId)) {
        return res.status(400).send({ status: 'error', message: 'Invalid friend ID' })
      }

      const friendship = await API.friendship.findByUsers(userId, friendId)
      if (!friendship) {
        return res.status(404).send({ status: 'error', message: 'Friendship not found' })
      }
      await API.friendship.delete(friendship._id)

      const { users } = require('../..')
      const deletedFriendSocket = users[friendId]
      if (deletedFriendSocket) {
        const io = app.get('socketio')
        io.to(deletedFriendSocket).emit('friendship-deleted', {
          user: { _id: userId },
          friendshipId: friendship._id,
        })
      }

      return res.status(200).send({ status: 'success', message: 'Friendship deleted', friendId })
    } catch (err) {
      return res
        .status(500)
        .send({ status: 'error', message: 'Database is down, we are working to fix this' })
    }
  }
)

module.exports = router
