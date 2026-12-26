const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const http = require('node:http')
const jwt = require('jsonwebtoken')

process.env.SECRET = 'roshambo-test-secret'

const apiPath = require.resolve('../db/API')
const originalApi = require(apiPath)
const API = {
  ...originalApi,
  friendship: { ...originalApi.friendship },
}
require.cache[apiPath].exports = API

const router = require('../routes/Battles')
const app = express()
app.use('/battles', router)

let server
let baseUrl

const userId = '123e4567-e89b-42d3-a456-426614174000'
const friendId = '123e4567-e89b-42d3-a456-426614174001'
const friendshipId = '123e4567-e89b-42d3-a456-426614174002'
const token = (id = userId) =>
  jwt.sign({ tokenUser: { userId: id } }, process.env.SECRET, { expiresIn: '1h' })

before(async () => {
  server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  delete require.cache[require.resolve('../routes/Battles')]
  require.cache[apiPath].exports = originalApi
})

const get = async (id = friendshipId, authToken = token()) => {
  const response = await fetch(`${baseUrl}/battles/${id}`, {
    headers: authToken ? { 'x-auth-token': authToken } : {},
  })
  return { status: response.status, body: await response.json() }
}

const friendship = (status = 'accepted') => ({
  _id: friendshipId,
  status,
  participants: [userId, friendId],
  sender: { _id: userId, name: 'Player1' },
  receiver: { _id: friendId, name: 'Player2' },
})

test('battle route requires authentication', async () => {
  const result = await get(friendshipId, null)
  assert.equal(result.status, 401)
  assert.equal(result.body.msg, 'Authorization denied')
})

test('battle route rejects malformed and invalid tokens', async () => {
  const result = await get(friendshipId, 'not-a-valid-token')
  assert.equal(result.status, 401)
})

test('battle route validates friendship IDs', async () => {
  const result = await get('not-a-uuid')
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Invalid friendship ID')
})

test('battle route returns not found for a missing friendship', async () => {
  API.friendship.findById = async (id) => {
    assert.equal(id, friendshipId)
    return null
  }

  const result = await get()
  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'Friendship not found')
})

test('battle route rejects friendships that are not accepted', async (t) => {
  for (const status of ['pending', 'rejected']) {
    await t.test(status, async () => {
      API.friendship.findById = async () => friendship(status)
      const result = await get()
      assert.equal(result.status, 403)
      assert.equal(result.body.message, 'Friendship not accepted')
    })
  }
})

test('battle route rejects users who are not participants', async () => {
  API.friendship.findById = async () => friendship()
  const result = await get(friendshipId, token('123e4567-e89b-42d3-a456-426614174099'))
  assert.equal(result.status, 401)
  assert.equal(result.body.message, 'Not authorized')
})

test('battle route returns room and participant details for accepted participants', async () => {
  const accepted = friendship()
  API.friendship.findById = async () => accepted

  const result = await get()

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, {
    roomId: friendshipId,
    success: true,
    status: 'success',
    users: [accepted.sender, accepted.receiver],
    message: 'Friendship found',
  })
})

test('battle route handles database errors', async () => {
  API.friendship.findById = async () => {
    throw new Error('database unavailable')
  }

  const result = await get()
  assert.equal(result.status, 500)
  assert.match(result.body.message, /Database is down/)
})
