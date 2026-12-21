const crypto = require('crypto')
const { pipeline } = require('stream/promises')
const express = require('express')
const multer = require('multer')
const storage = require('../storage')
const API = require('../db/API')
const auth = require('../middleware/auth')

const router = express.Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5000000 },
  fileFilter: (_, file, callback) => {
    if (!['image/jpeg', 'image/png'].includes(file.mimetype)) {
      return callback(new Error('Only PNG and JPEG images are supported'))
    }
    callback(null, true)
  },
})

const getImageType = (buffer) => {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return { extension: '.png', contentType: 'image/png' }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    return { extension: '.jpg', contentType: 'image/jpeg' }

  return null
}

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params

    if (!/^[a-f0-9-]{36}\.(jpg|jpeg|png)$/i.test(id)) {
      return res.status(400).send({ status: 'error', message: 'Invalid image id' })
    }

    const image = await storage.download(id)
    res.set('Content-Type', image.ContentType)
    res.set('Cache-Control', 'public, max-age=86400')
    await pipeline(image.Body, res)
  } catch (error) {
    if (res.headersSent) return res.destroy(error)

    if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) {
      return res.status(404).send({ err: 'Image not found' })
    }

    return res.status(500).send({ status: 'error', message: 'Image retrieval error' })
  }
})

router.post(
  '/',
  auth,
  (req, res, next) => {
    upload.single('image')(req, res, (error) => {
      if (!error) return next()

      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).send({ status: 'error', message: 'Image must be 5 MB or smaller' })
      }

      return res.status(400).send({ status: 'error', message: error.message })
    })
  },
  async (req, res) => {
    if (!req.file) {
      return res.status(400).send({ status: 'error', message: 'A PNG or JPEG image is required' })
    }

    const imageType = getImageType(req.file.buffer)
    if (!imageType || imageType.contentType !== req.file.mimetype) {
      return res.status(400).send({ status: 'error', message: 'Invalid image file' })
    }

    const { userId } = req.tokenUser
    const id = `${crypto.randomUUID()}${imageType.extension}`

    try {
      await storage.upload(id, req.file.buffer, imageType.contentType)

      const previousProfilePic = await API.user.updateProfilePicture(userId, id)
      if (previousProfilePic === null) {
        await storage.delete(id)
        return res.status(404).send({ status: 'error', message: 'User not found' })
      }
      if (previousProfilePic && /^[a-f0-9-]{36}\.(jpg|jpeg|png)$/i.test(previousProfilePic)) {
        await storage.delete(previousProfilePic).catch(() => {})
      }

      return res.status(201).send({ status: 'success', message: 'Image uploaded', profilePic: id })
    } catch (error) {
      await storage.delete(id).catch(() => {})
      return res.status(500).send({ status: 'error', message: 'Image upload error' })
    }
  }
)

module.exports = router
