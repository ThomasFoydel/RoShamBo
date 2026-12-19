const express = require('express')
const API = require('../../mongoDB/API')
const auth = require('../../middleware/auth')

const router = express.Router()

router.post('/', auth, async (req, res) => {
  try {
    const { title, content } = req.body
    const { userId } = req.tokenUser
    const post = await API.post.create(title, content, userId)
    return res.status(201).send({ status: 'success', message: 'Post created', post })
  } catch (err) {
    res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.get('/', async (req, res) => {
  try {
    const requestedPage = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20))
    const total = Math.min(await API.post.count(), 100)
    const pages = Math.ceil(total / limit)
    const page = Math.min(requestedPage, Math.max(1, pages))
    const skip = (page - 1) * limit
    const posts = await API.post.findAll(skip, Math.min(limit, total - skip))

    return res.status(200).send({
      status: 'success',
      message: 'Posts found',
      posts,
      pagination: { page, limit, total, pages },
    })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.get('/:postId', async (req, res) => {
  try {
    const post = await API.post.findById(req.params.postId)
    if (!post) return res.status(404).send({ status: 'error', message: 'Post not found' })
    return res.status(200).send({ status: 'success', post })
  } catch (err) {
    return res.status(400).send({ status: 'error', message: 'Invalid post ID' })
  }
})

router.get('/:postId/comments', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20))
    const skip = (page - 1) * limit
    const { postId } = req.params
    const post = await API.post.findById(postId)

    if (!post) return res.status(404).send({ status: 'error', message: 'Post not found' })

    const [comments, total] = await Promise.all([
      API.comment.findByPostId(postId, skip, limit),
      API.comment.countByPostId(postId),
    ])

    return res.status(200).send({
      status: 'success',
      comments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (err) {
    return res.status(400).send({ status: 'error', message: 'Invalid post ID' })
  }
})

router.delete('/:postId', auth, async (req, res) => {
  try {
    const { userId } = req.tokenUser
    const { postId } = req.params
    const foundPost = await API.post.findById(postId)
    if (!foundPost) {
      return res.status(404).send({ status: 'error', message: 'Post not found' })
    }
    if (foundPost.author._id.toString() !== userId) {
      return res.status(401).send({ status: 'error', message: 'Not authorized' })
    }
    await API.comment.deleteByPostId(foundPost._id)
    const deletedPost = await API.post.delete(postId)
    if (!deletedPost) {
      return res.status(501).send({ status: 'error', message: 'Post deletion failed' })
    }
    return res
      .status(200)
      .send({ status: 'success', message: 'Post deleted', postId: deletedPost._id.toString() })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

module.exports = router
