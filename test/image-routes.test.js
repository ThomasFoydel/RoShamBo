const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const http = require('node:http')
const jwt = require('jsonwebtoken')
const { Readable } = require('node:stream')

process.env.SECRET = 'roshambo-test-secret'

const storagePath = require.resolve('../storage')
const apiPath = require.resolve('../db/API')
const originalStorage = require(storagePath)
const originalApi = require(apiPath)

const storage = {
  upload: async () => {},
  download: async () => ({
    ContentType: 'image/png',
    Body: Readable.from([png]),
  }),
  delete: async () => {},
}

const API = {
  user: {
    updateProfilePicture: async () => null,
  },
}

require.cache[storagePath].exports = storage
require.cache[apiPath].exports = API

const router = require('../routes/Images')
const app = express()
app.use('/images', router)

let server
let baseUrl

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00])

const token = (userId = 'user-1') =>
  jwt.sign({ tokenUser: { userId } }, process.env.SECRET, { expiresIn: '1h' })

const uploadImage = async (options = {}) => {
  const form = new FormData()
  if (options.file !== false) {
    form.append(
      'image',
      new Blob([options.buffer || png], {
        type: options.type || 'image/png',
      }),
      options.filename || 'image.png'
    )
  }

  const response = await fetch(`${baseUrl}/images/`, {
    method: 'POST',
    headers: options.auth === false ? {} : { 'x-auth-token': options.token || token() },
    body: form,
  })

  return {
    status: response.status,
    body: await response.json(),
  }
}

before(async () => {
  server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  delete require.cache[require.resolve('../routes/Images')]
  require.cache[storagePath].exports = originalStorage
  require.cache[apiPath].exports = originalApi
})

const resetMocks = () => {
  storage.upload = async () => {}
  storage.download = async () => ({
    ContentType: 'image/png',
    Body: Readable.from([png]),
  })
  storage.delete = async () => {}
  API.user.updateProfilePicture = async () => undefined
}

test('image upload requires authentication', async () => {
  const result = await uploadImage({ auth: false })
  assert.equal(result.status, 401)
  assert.equal(result.body.msg, 'Authorization denied')
})

test('image upload requires a file', async () => {
  const result = await uploadImage({ file: false })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'A PNG or JPEG image is required')
})

test('image upload rejects unsupported MIME types', async () => {
  const result = await uploadImage({ type: 'image/gif' })
  assert.equal(result.status, 400)
  assert.match(result.body.message, /Only PNG and JPEG/)
})

test('image upload rejects files larger than 5 MB', async () => {
  const result = await uploadImage({
    buffer: Buffer.alloc(5000001),
  })
  assert.equal(result.status, 413)
  assert.equal(result.body.message, 'Image must be 5 MB or smaller')
})

test('image upload rejects content that does not match its MIME type', async (t) => {
  for (const [name, buffer, type] of [
    ['invalid PNG signature', Buffer.from('not a PNG'), 'image/png'],
    ['JPEG content labeled as PNG', jpeg, 'image/png'],
    ['PNG content labeled as JPEG', png, 'image/jpeg'],
  ]) {
    await t.test(name, async () => {
      resetMocks()
      let uploads = 0
      storage.upload = async () => {
        uploads += 1
      }

      const result = await uploadImage({ buffer, type })

      assert.equal(result.status, 400)
      assert.equal(result.body.message, 'Invalid image file')
      assert.equal(uploads, 0)
    })
  }
})

test('image upload stores a valid PNG and updates the authenticated user', async () => {
  resetMocks()
  let uploadArgs
  let updateArgs

  storage.upload = async (...args) => {
    uploadArgs = args
  }
  API.user.updateProfilePicture = async (...args) => {
    updateArgs = args
    return undefined
  }

  const result = await uploadImage()

  assert.equal(result.status, 201)
  assert.equal(result.body.status, 'success')
  assert.equal(result.body.message, 'Image uploaded')
  assert.match(result.body.profilePic, /^[a-f0-9-]{36}\.png$/)
  assert.deepEqual(uploadArgs, [result.body.profilePic, png, 'image/png'])
  assert.deepEqual(updateArgs, ['user-1', result.body.profilePic])
})

test('image upload supports valid JPEG files', async () => {
  resetMocks()
  let uploadedContentType

  storage.upload = async (_, __, contentType) => {
    uploadedContentType = contentType
  }
  API.user.updateProfilePicture = async () => undefined

  const result = await uploadImage({
    buffer: jpeg,
    type: 'image/jpeg',
    filename: 'image.jpg',
  })

  assert.equal(result.status, 201)
  assert.match(result.body.profilePic, /^[a-f0-9-]{36}\.jpg$/)
  assert.equal(uploadedContentType, 'image/jpeg')
})

test('image upload deletes the previous profile picture after replacement', async () => {
  resetMocks()
  const deleted = []

  API.user.updateProfilePicture = async () => '123e4567-e89b-12d3-a456-426614174000.png'
  storage.delete = async (key) => {
    deleted.push(key)
  }

  const result = await uploadImage()

  assert.equal(result.status, 201)
  assert.deepEqual(deleted, ['123e4567-e89b-12d3-a456-426614174000.png'])
})

test('image upload does not delete a previous value that is not an image key', async () => {
  resetMocks()
  const deleted = []

  API.user.updateProfilePicture = async () => 'legacy-profile-value'
  storage.delete = async (key) => {
    deleted.push(key)
  }

  const result = await uploadImage()

  assert.equal(result.status, 201)
  assert.deepEqual(deleted, [])
})

test('image upload deletes the new image when the user does not exist', async () => {
  resetMocks()
  const deleted = []

  API.user.updateProfilePicture = async () => null
  storage.delete = async (key) => {
    deleted.push(key)
  }

  const result = await uploadImage()

  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'User not found')
  assert.equal(deleted.length, 1)
  assert.match(deleted[0], /^[a-f0-9-]{36}\.png$/)
})

test('image upload cleans up the new image when the database update fails', async () => {
  resetMocks()
  const deleted = []

  API.user.updateProfilePicture = async () => {
    throw new Error('database unavailable')
  }
  storage.delete = async (key) => {
    deleted.push(key)
  }

  const result = await uploadImage()

  assert.equal(result.status, 500)
  assert.equal(result.body.message, 'Image upload error')
  assert.equal(deleted.length, 1)
})

test('image upload cleans up when storage upload fails', async () => {
  resetMocks()
  const deleted = []

  storage.upload = async () => {
    throw new Error('storage unavailable')
  }
  storage.delete = async (key) => {
    deleted.push(key)
  }

  const result = await uploadImage()

  assert.equal(result.status, 500)
  assert.equal(result.body.message, 'Image upload error')
  assert.equal(deleted.length, 1)
})

test('image upload succeeds when deleting the previous image fails', async () => {
  resetMocks()

  API.user.updateProfilePicture = async () => '123e4567-e89b-12d3-a456-426614174000.png'
  storage.delete = async () => {
    throw new Error('delete failed')
  }

  const result = await uploadImage()

  assert.equal(result.status, 201)
})

test('image retrieval rejects invalid image IDs', async () => {
  const response = await fetch(`${baseUrl}/images/not-an-image`)
  const body = await response.json()

  assert.equal(response.status, 400)
  assert.equal(body.message, 'Invalid image id')
})

test('image retrieval streams the image with content and cache headers', async () => {
  resetMocks()
  let downloadedKey

  storage.download = async (key) => {
    downloadedKey = key
    return {
      ContentType: 'image/png',
      Body: Readable.from([png]),
    }
  }

  const id = '123e4567-e89b-12d3-a456-426614174000.png'
  const response = await fetch(`${baseUrl}/images/${id}`)

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  assert.equal(response.headers.get('cache-control'), 'public, max-age=86400')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png)
  assert.equal(downloadedKey, id)
})

test('image retrieval returns not found for missing S3 objects', async () => {
  resetMocks()
  storage.download = async () => {
    const error = new Error('missing')
    error.name = 'NoSuchKey'
    throw error
  }

  const id = '123e4567-e89b-12d3-a456-426614174000.png'
  const response = await fetch(`${baseUrl}/images/${id}`)

  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { err: 'Image not found' })
})

test('image retrieval handles storage errors', async () => {
  resetMocks()
  storage.download = async () => {
    throw new Error('storage unavailable')
  }

  const id = '123e4567-e89b-12d3-a456-426614174000.png'
  const response = await fetch(`${baseUrl}/images/${id}`)

  assert.equal(response.status, 500)
  assert.equal((await response.json()).message, 'Image retrieval error')
})
