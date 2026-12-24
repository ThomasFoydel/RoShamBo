const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const http = require('node:http')
const createMessageRouter = require('../routes/Messages')

const userId = '123e4567-e89b-42d3-a456-426614174000'
const friendId = '123e4567-e89b-42d3-a456-426614174001'
const messages = [{ id: 'message-1', content: 'Hello' }]
const calls = []
const emitted = []
const users = { [userId]: 'sender-socket', [friendId]: 'friend-socket' }
const createdMessage = { id: 'message-2', content: 'Hello there' }
const API = {
  message: {
    findByUsers: async (...args) => {
      calls.push(args)
      return messages
    },
    create: async (...args) => {
      calls.push(args)
      return createdMessage
    },
  },
}

const auth = (req, res, next) => {
  if (req.headers.authorization !== 'Bearer test-token') {
    return res.status(401).json({ message: 'Unauthorized' })
  }
  req.tokenUser = { userId }
  next()
}

const app = express()
app.use(express.json())
app.set('socketio', {
  to: (socketId) => ({
    emit: (event, payload) => emitted.push({ socketId, event, payload }),
  }),
})
app.use('/messages', createMessageRouter({ API, users, auth }))

let server
let baseUrl

before(async () => {
  server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
})

const request = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}/messages${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  })
  return { status: response.status, body: await response.json() }
}

test('retrieving messages returns the conversation', async () => {
  calls.length = 0
  const result = await request(`/${friendId}`, {
    headers: { authorization: 'Bearer test-token' },
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Messages found')
  assert.deepEqual(result.body.messages, messages)
  assert.deepEqual(calls, [[userId, friendId]])
})

test('retrieving messages requires authentication', async () => {
  const result = await request(`/${friendId}`)
  assert.equal(result.status, 401)
})

test('retrieving messages handles database errors', async () => {
  API.message.findByUsers = async () => {
    throw new Error('database unavailable')
  }
  const result = await request(`/${friendId}`, {
    headers: { authorization: 'Bearer test-token' },
  })
  assert.equal(result.status, 500)
  assert.equal(result.body.status, 'error')
})

test('sending a message requires authentication', async () => {
  const result = await request('/', {
    method: 'POST',
    body: JSON.stringify({ receiver: friendId, content: 'Hello' }),
  })
  assert.equal(result.status, 401)
})

test('sending a message requires a receiver and content', async () => {
  const result = await request('/', {
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: JSON.stringify({ receiver: friendId }),
  })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Receiver and content are required')
})

test('sending a message rejects content longer than 500 characters', async () => {
  const result = await request('/', {
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: JSON.stringify({ receiver: friendId, content: 'a'.repeat(501) }),
  })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Content cannot exceed 500 characters')
})

test('sending a message persists it and notifies both online users', async () => {
  calls.length = 0
  emitted.length = 0
  const result = await request('/', {
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: JSON.stringify({ receiver: friendId, content: 'Hello there' }),
  })

  assert.equal(result.status, 201)
  assert.equal(result.body.message, 'Message sent')
  assert.deepEqual(result.body.messageData, createdMessage)
  assert.deepEqual(calls, [[userId, friendId, 'Hello there']])
  assert.deepEqual(emitted, [
    { socketId: 'friend-socket', event: 'chat-message-notification', payload: createdMessage },
    { socketId: 'friend-socket', event: 'chat-message', payload: createdMessage },
    { socketId: 'sender-socket', event: 'chat-message', payload: createdMessage },
  ])
})

test('sending a message still succeeds when the receiver is offline', async () => {
  emitted.length = 0
  const result = await request('/', {
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: JSON.stringify({ receiver: 'offline-user', content: 'Hello' }),
  })
  assert.equal(result.status, 201)
  assert.deepEqual(emitted, [
    { socketId: 'sender-socket', event: 'chat-message', payload: createdMessage },
  ])
})

test('sending a message handles database errors', async () => {
  API.message.create = async () => {
    throw new Error('database unavailable')
  }
  const result = await request('/', {
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: JSON.stringify({ receiver: friendId, content: 'Hello' }),
  })
  assert.equal(result.status, 500)
  assert.equal(result.body.status, 'error')
})
