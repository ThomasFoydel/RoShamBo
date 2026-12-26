const { after, before, beforeEach, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const http = require('node:http')
const jwt = require('jsonwebtoken')

process.env.SECRET = 'roshambo-test-secret'

const apiPath = require.resolve('../db/API')
const serverPath = require.resolve('..')
const originalApi = require(apiPath)
const originalServer = require.cache[serverPath]
const API = {
  ...originalApi,
  user: { ...originalApi.user },
  friendship: { ...originalApi.friendship },
}
const users = {}
require.cache[apiPath].exports = API
const Module = require('node:module')
const serverMock = new Module(serverPath)
serverMock.filename = serverPath
serverMock.loaded = true
serverMock.exports = { users }
require.cache[serverPath] = serverMock

const router = require('../routes/User/Friendships')
const app = express()
app.use(express.json())
app.use((req, res, next) => {
  app.set('socketio', {
    to: (socketId) => ({
      emit: (event, payload) => emitted.push({ socketId, event, payload }),
    }),
  })
  next()
})
app.use('/friendships', router)

let server
let baseUrl
let emitted = []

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
  delete require.cache[require.resolve('../routes/User/Friendships')]
  require.cache[apiPath].exports = originalApi
  if (originalServer) require.cache[serverPath] = originalServer
  else delete require.cache[serverPath]
})

const request = async (path, method = 'GET', body, authToken = token()) => {
  const response = await fetch(`${baseUrl}/friendships${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-auth-token': authToken,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return { status: response.status, body: await response.json() }
}

const friendship = (status = 'pending') => ({
  _id: friendshipId,
  status,
  sender: { _id: userId },
  receiver: { _id: friendId },
})

beforeEach(() => {
  emitted = []
  Object.keys(users).forEach((key) => delete users[key])
})

test('sending a friend request validates IDs', async () => {
  const result = await request('/', 'POST', { id: 'invalid' })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Invalid ID(s)')
})

test('sending a friend request rejects self-requests', async () => {
  const result = await request('/', 'POST', { id: userId })
  assert.equal(result.status, 400)
  assert.match(result.body.message, /yourself/)
})

test('sending a friend request creates a request and notifies the receiver', async () => {
  const sender = { _id: userId, name: 'Sender' }
  const created = friendship()
  API.user.findById = async () => sender
  API.friendship.findByUsers = async () => null
  API.friendship.create = async (from, to) => {
    assert.equal(from, userId)
    assert.equal(to, friendId)
    return created
  }
  users[friendId] = 'receiver-socket'

  const result = await request('/', 'POST', { id: friendId })

  assert.equal(result.status, 201)
  assert.deepEqual(result.body.newFriendRequest, created)
  assert.deepEqual(emitted, [
    {
      socketId: 'receiver-socket',
      event: 'new-friendrequest',
      payload: { user: sender, friendRequest: created },
    },
  ])
})

test('sending a request rejects an existing outgoing pending request', async () => {
  API.user.findById = async () => ({ _id: userId })
  API.friendship.findByUsers = async () => friendship()
  const result = await request('/', 'POST', { id: friendId })
  assert.equal(result.status, 409)
  assert.match(result.body.message, /already sent/)
})

test('sending a request accepts an incoming pending request', async () => {
  const incoming = {
    ...friendship(),
    sender: { _id: friendId },
    receiver: { _id: userId },
  }
  const accepted = { ...incoming, status: 'accepted' }
  API.user.findById = async () => ({ _id: userId })
  API.friendship.findByUsers = async () => incoming
  API.friendship.accept = async (id) => {
    assert.equal(id, friendshipId)
    return accepted
  }
  API.user.findById = async (id) => ({ _id: id })
  users[friendId] = 'sender-socket'

  const result = await request('/', 'POST', { id: friendId })

  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Friend request accepted')
  assert.deepEqual(result.body.friendship, accepted)
  assert.equal(emitted[0].event, 'friendrequest-accepted')
})

test('sending a request rejects an existing accepted friendship', async () => {
  API.user.findById = async () => ({ _id: userId })
  API.friendship.findByUsers = async () => friendship('accepted')
  const result = await request('/', 'POST', { id: friendId })
  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'Already friends')
})

test('sending a friend request handles duplicate database constraints', async () => {
  API.user.findById = async () => ({ _id: userId })
  API.friendship.findByUsers = async () => null
  API.friendship.create = async () => {
    throw Object.assign(new Error('duplicate'), { code: '23505' })
  }
  const result = await request('/', 'POST', { id: friendId })
  assert.equal(result.status, 409)
  assert.match(result.body.message, /already exists/)
})

test('sending a friend request handles database errors', async () => {
  API.user.findById = async () => {
    throw new Error('database unavailable')
  }
  const result = await request('/', 'POST', { id: friendId })
  assert.equal(result.status, 500)
})

test('responding to a missing friend request returns not found', async () => {
  API.friendship.findById = async () => null
  const result = await request('/', 'PUT', { friendshipId, accept: true })
  assert.equal(result.status, 404)
})

test('responding to another user request is forbidden', async () => {
  API.friendship.findById = async () => ({
    ...friendship(),
    receiver: { _id: friendId },
  })
  const result = await request('/', 'PUT', { friendshipId, accept: true })
  assert.equal(result.status, 401)
})

test('responding to a non-pending request returns conflict', async () => {
  API.friendship.findById = async () => friendship('accepted')
  const result = await request('/', 'PUT', { friendshipId, accept: true }, token(friendId))
  assert.equal(result.status, 409)
})

test('accepting a request updates the friendship and notifies the sender', async () => {
  const pending = friendship()
  API.friendship.findById = async () => pending
  API.friendship.accept = async () => ({ ...pending, status: 'accepted' })
  API.user.findById = async (id) => ({ _id: id })
  users[userId] = 'sender-socket'

  const result = await request('/', 'PUT', { friendshipId, accept: true }, token(friendId))

  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Friend request accepted')
  assert.equal(emitted[0].event, 'friendrequest-accepted')
})

test('rejecting a request updates the friendship without notifying the sender', async () => {
  const pending = friendship()
  API.friendship.findById = async () => pending
  API.friendship.reject = async () => ({ ...pending, status: 'rejected' })
  API.user.findById = async (id) => ({ _id: id })

  const result = await request('/', 'PUT', { friendshipId, accept: false }, token(friendId))

  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Friend request rejected')
  assert.deepEqual(emitted, [])
})

test('responding handles a request that is no longer pending', async () => {
  API.friendship.findById = async () => friendship()
  API.friendship.accept = async () => null
  const result = await request('/', 'PUT', { friendshipId, accept: true }, token(friendId))
  assert.equal(result.status, 409)
})

test('fetching pending friend requests returns the user requests', async () => {
  const requests = [friendship()]
  API.friendship.findPending = async (id) => {
    assert.equal(id, userId)
    return requests
  }
  const result = await request('/requests')
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.friendRequests, requests)
})

test('listing friendships returns the current friend list', async () => {
  const friendships = [friendship('accepted')]
  API.friendship.findFriendlist = async (id) => {
    assert.equal(id, userId)
    return friendships
  }
  const result = await request('/')
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.friendships, friendships)
})

test('deleting a friendship validates the friend ID', async () => {
  const result = await request('/invalid', 'DELETE')
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Invalid friend ID')
})

test('deleting a missing friendship returns not found', async () => {
  API.friendship.findByUsers = async () => null
  const result = await request(`/${friendId}`, 'DELETE')
  assert.equal(result.status, 404)
})

test('deleting a friendship removes it and notifies the friend', async () => {
  const existing = friendship('accepted')
  API.friendship.findByUsers = async () => existing
  API.friendship.delete = async (id) => {
    assert.equal(id, friendshipId)
  }
  users[friendId] = 'friend-socket'

  const result = await request(`/${friendId}`, 'DELETE')

  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Friendship deleted')
  assert.deepEqual(emitted, [
    {
      socketId: 'friend-socket',
      event: 'friendship-deleted',
      payload: { user: { _id: userId }, friendshipId },
    },
  ])
})

test('friendship routes reject unauthenticated requests', async () => {
  const result = await request('/', 'GET', undefined, '')
  assert.equal(result.status, 401)
})

test('friendship list handles database errors', async () => {
  API.friendship.findFriendlist = async () => {
    throw new Error('database unavailable')
  }
  const result = await request('/')
  assert.equal(result.status, 500)
})
