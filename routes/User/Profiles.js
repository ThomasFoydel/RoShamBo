const express = require('express')
const API = require('../../db/API')
const auth = require('../../middleware/auth')

const router = express.Router()

router.get('/:profileId/posts', async (req, res) => {
  try {
    const { profileId } = req.params

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profileId)
    ) {
      return res.status(400).send({ status: 'error', message: 'Invalid profile ID' })
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20))
    const skip = (page - 1) * limit

    const [posts, total] = await Promise.all([
      API.post.findByAuthor(profileId, skip, limit),
      API.post.countByAuthor(profileId),
    ])

    return res.status(200).send({
      status: 'success',
      posts,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.get('/:profileId', async (req, res) => {
  try {
    const userId = req.header('userId')
    const { profileId } = req.params
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (
      !uuidPattern.test(profileId) ||
      (userId && userId !== 'null' && userId !== 'undefined' && !uuidPattern.test(userId))
    ) {
      return res.status(400).send({ status: 'error', message: 'Invalid ID(s)' })
    }
    const friendship =
      userId && userId !== 'null' && userId !== 'undefined'
        ? await API.friendship.findByUsers(userId, profileId)
        : null
    const userProfile = await API.user.findById(profileId)
    if (!userProfile) {
      return res.status(404).send({ status: 'error', message: 'Profile not found' })
    }
    return res
      .status(200)
      .send({ friendship, status: 'success', user: userProfile, message: 'Profile found' })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

router.put('/', auth, async (req, res) => {
  try {
    const { userId } = req.tokenUser
    const update = req.body
    const allowedFields = ['name', 'displayEmail', 'profilePic', 'bio']

    if (
      !update ||
      typeof update !== 'object' ||
      Array.isArray(update) ||
      !Object.keys(update).some((key) => allowedFields.includes(key))
    ) {
      return res.status(400).send({ status: 'error', message: 'Invalid profile update' })
    }

    if (
      ('name' in update &&
        (typeof update.name !== 'string' || update.name.length < 5 || update.name.length > 10)) ||
      ('displayEmail' in update &&
        (typeof update.displayEmail !== 'string' ||
          !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(update.displayEmail))) ||
      ('bio' in update && (typeof update.bio !== 'string' || update.bio.length > 199)) ||
      ('profilePic' in update && typeof update.profilePic !== 'string')
    ) {
      return res.status(400).send({ status: 'error', message: 'Invalid profile field value' })
    }

    const user = await API.user.updateProfile(userId, update)
    if (!user) return res.status(404).send({ status: 'error', message: 'User not found' })
    return res.status(200).send({ status: 'success', message: 'Profile updated', user })
  } catch (err) {
    return res
      .status(500)
      .send({ status: 'error', message: 'Database is down, we are working to fix this' })
  }
})

module.exports = router
