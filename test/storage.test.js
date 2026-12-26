const assert = require('node:assert/strict')
const Module = require('node:module')
const { test } = require('node:test')

const originalLoad = Module._load
const commands = []

class FakeS3Client {
  constructor(config) {
    this.config = config
    this.send = async (command) => {
      commands.push(command)
      if (this.error) throw this.error
      return { success: true }
    }
    client = this
  }
}

class PutObjectCommand {
  constructor(input) {
    this.input = input
  }
}

class GetObjectCommand {
  constructor(input) {
    this.input = input
  }
}

class DeleteObjectCommand {
  constructor(input) {
    this.input = input
  }
}

let client

Module._load = function (request, parent, isMain) {
  if (request === '@aws-sdk/client-s3') {
    return {
      S3Client: FakeS3Client,
      PutObjectCommand,
      GetObjectCommand,
      DeleteObjectCommand,
    }
  }

  return originalLoad.call(this, request, parent, isMain)
}

const storagePath = require.resolve('../storage')
delete require.cache[storagePath]
const storage = require('../storage')
Module._load = originalLoad

test('configures the S3 client with endpoint, region, credentials, and path-style access', () => {
  assert.equal(client.config.endpoint, process.env.AWS_ENDPOINT_URL_S3)
  assert.equal(client.config.region, process.env.AWS_REGION)
  assert.equal(client.config.forcePathStyle, true)
  assert.equal(client.config.credentials.accessKeyId, process.env.AWS_ACCESS_KEY_ID)
  assert.equal(client.config.credentials.secretAccessKey, process.env.AWS_SECRET_ACCESS_KEY)
})

test('uploads an object with the expected bucket, key, body, and content type', async () => {
  commands.length = 0
  const body = Buffer.from('image data')

  const result = await storage.upload('profile.png', body, 'image/png')

  assert.deepEqual(result, { success: true })
  assert.equal(commands.length, 1)
  assert.ok(commands[0] instanceof PutObjectCommand)
  assert.deepEqual(commands[0].input, {
    Bucket: 'roshambo',
    Key: 'profile.png',
    Body: body,
    ContentType: 'image/png',
  })
})

test('downloads an object using the expected bucket and key', async () => {
  commands.length = 0

  const result = await storage.download('profile.png')

  assert.deepEqual(result, { success: true })
  assert.equal(commands.length, 1)
  assert.ok(commands[0] instanceof GetObjectCommand)
  assert.deepEqual(commands[0].input, {
    Bucket: 'roshambo',
    Key: 'profile.png',
  })
})

test('deletes an object using the expected bucket and key', async () => {
  commands.length = 0

  const result = await storage.delete('profile.png')

  assert.deepEqual(result, { success: true })
  assert.equal(commands.length, 1)
  assert.ok(commands[0] instanceof DeleteObjectCommand)
  assert.deepEqual(commands[0].input, {
    Bucket: 'roshambo',
    Key: 'profile.png',
  })
})

test('propagates S3 client errors', async () => {
  const error = new Error('S3 request failed')
  client.error = error

  await assert.rejects(storage.download('missing.png'), (caught) => {
    assert.equal(caught, error)
    return true
  })

  client.error = null
})
