const express = require('express')
const mongoose = require('mongoose')
const API = require('../../mongoDB/API')
const auth = require('../../middleware/auth')

const router = express.Router()

router.post('/', auth, async (req, res) => {
  try {
    const sender = req.tokenUser.userId
    const receiver = req.body.id
    let senderId
    let receiverId

    try {
      senderId = new mongoose.Types.ObjectId(sender)
      receiverId = new mongoose.Types.ObjectId(receiver)
    } catch (err) {
      return res.status(404).send({ status: 'error', message: 'Invalid ID(s)' })
    }

    const { users } = require('../..')
    const io = req.app.get('socketio')
    const user = await API.user.findById(sender)

    const existingFriendship = await API.friendship.findByUsers(senderId, receiverId)
    if (existingFriendship?.status === 'pending') {
      if (existingFriendship.receiver.toString() !== sender) {
        return res.status(409).send({ status: 'error', message: 'Friend request already sent' })
      }

      const acceptedFriendship = await API.friendship.accept(existingFriendship._id)

      const originalSenderId = existingFriendship.sender.toString()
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
    io.to(receiverSocket).emit('new-friendrequest', { user, friendRequest: newFriendRequest })
    return res
      .status(201)
      .send({ status: 'success', message: 'Friend request sent', newFriendRequest })
  } catch (err) {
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

    if (friendrequest.receiver._id.toString() !== userId) {
      return res.status(401).send({ status: 'error', message: 'Not authorized' })
    }

    await API.friendship[accept ? 'accept' : 'reject'](friendshipId)

    const sender = await API.user.findById(friendrequest.sender._id)

    if (accept) {
      const { users } = require('../..')
      const newFriendId = friendrequest.sender._id.toString()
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
