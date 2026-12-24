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
  user: { ...originalApi.user },
  friendship: { ...originalApi.friendship },
}
require.cache[apiPath].exports = API

const router = require('../routes/User/Profiles')
const app = express()
app.use(express.json())
app.use('/profiles', router)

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
  delete require.cache[require.resolve('../routes/User/Profiles')]
  require.cache[apiPath].exports = originalApi
})

const token = (userId = 'user-1') =>
  jwt.sign({ tokenUser: { userId } }, process.env.SECRET, { expiresIn: '1h' })

const updateProfile = async (body, authToken = token()) => {
  const response = await fetch(`${baseUrl}/profiles/`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-auth-token': authToken,
    },
    body: JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}

test('profile update accepts valid fields and uses the authenticated user ID', async () => {
  let updateArgs
  API.user.updateProfile = async (...args) => {
    updateArgs = args
    return { _id: 'user-1', name: 'Player2', bio: 'Hello' }
  }

  const result = await updateProfile({ name: 'Player2', bio: 'Hello' })

  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Profile updated')
  assert.deepEqual(updateArgs, ['user-1', { name: 'Player2', bio: 'Hello' }])
})

test('profile update rejects empty and unsupported updates', async (t) => {
  for (const [name, body] of [
    ['empty object', {}],
    ['unsupported field', { email: 'new@example.com' }],
    ['array', ['Player2']],
    ['missing body', undefined],
  ]) {
    await t.test(name, async () => {
      const result = await updateProfile(body)
      assert.equal(result.status, 400)
      assert.equal(result.body.message, 'Invalid profile update')
    })
  }
})

test('profile update validates name length and type', async (t) => {
  for (const [name, value] of [
    ['too short', 'Abcd'],
    ['too long', 'ElevenChars'],
    ['not text', 12345],
  ]) {
    await t.test(name, async () => {
      const result = await updateProfile({ name: value })
      assert.equal(result.status, 400)
      assert.ok(result.body.errors.name)
    })
  }
})

test('profile update validates display email', async (t) => {
  for (const [name, value] of [
    ['invalid address', 'not-an-email'],
    ['not text', 123],
  ]) {
    await t.test(name, async () => {
      const result = await updateProfile({ displayEmail: value })
      assert.equal(result.status, 400)
      assert.ok(result.body.errors.displayEmail)
    })
  }
})

test('profile update accepts an empty display email', async () => {
  API.user.updateProfile = async () => ({ _id: 'user-1', displayEmail: '' })
  const result = await updateProfile({ displayEmail: '' })
  assert.equal(result.status, 200)
})

test('profile update validates bio length and type', async (t) => {
  for (const [name, value] of [
    ['too long', 'x'.repeat(200)],
    ['not text', 123],
  ]) {
    await t.test(name, async () => {
      const result = await updateProfile({ bio: value })
      assert.equal(result.status, 400)
      assert.ok(result.body.errors.bio)
    })
  }
})

test('profile update validates profile picture type', async () => {
  const result = await updateProfile({ profilePic: 123 })
  assert.equal(result.status, 400)
  assert.ok(result.body.errors.profilePic)
})

test('profile update rejects unauthenticated requests', async () => {
  const result = await updateProfile({ name: 'Player2' }, '')
  assert.equal(result.status, 401)
  assert.equal(result.body.msg, 'Authorization denied')
})

test('profile update returns not found when the user does not exist', async () => {
  API.user.updateProfile = async () => null
  const result = await updateProfile({ name: 'Player2' })
  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'User not found')
})

test('profile update handles database errors', async () => {
  API.user.updateProfile = async () => {
    throw new Error('database unavailable')
  }
  const result = await updateProfile({ name: 'Player2' })
  assert.equal(result.status, 500)
  assert.match(result.body.message, /Database is down/)
})
