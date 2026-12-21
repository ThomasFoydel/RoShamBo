const express = require('express')
const API = require('../../db/API')
const auth = require('../../middleware/auth')

const router = express.Router()

router.post('/', auth, async (req, res) => {
  const { content, postId } = req.body
  const { userId } = req.tokenUser
  try {
    const user = await API.user.findById(userId)
    if (!user) {
      return res.status(404).send({ status: 'error', message: 'User not found' })
    }
    const post = await API.post.findById(postId)
    if (!post) {
      return res.status(404).send({ status: 'error', message: 'Post not found' })
    }
    const comment = await API.comment.create(content, user._id, postId)
    if (!comment) {
      return res.status(500).send({ status: 'error', message: 'Comment creation failed' })
    }
    return res.status(201).send({ status: 'success', message: 'Comment created', comment })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.delete('/:commentId', auth, async (req, res) => {
  const { userId } = req.tokenUser
  const { commentId } = req.params
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

  if (!uuidPattern.test(commentId)) {
    return res.status(400).send({ status: 'error', message: 'Invalid comment ID' })
  }

  try {
    const foundComment = await API.comment.find(commentId)
    if (!foundComment) {
      return res.status(404).send({ status: 'error', message: 'Comment not found' })
    }
    if (String(foundComment.author._id) !== String(userId)) {
      return res.status(401).send({ status: 'error', message: 'Not authorized' })
    }

    const deletedComment = await API.comment.delete(commentId)
    if (!deletedComment) {
      return res.status(500).send({ status: 'error', message: 'Comment deletion failed' })
    }
    return res.status(200).send({
      status: 'success',
      message: 'Comment deleted',
      commentId: deletedComment._id.toString(),
    })
  } catch (err) {
    return res.status(500).send({ status: 'error', message: 'Comment deletion failed' })
  }
})

module.exports = router
