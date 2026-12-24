const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const http = require('node:http')
const bcrypt = require('bcryptjs')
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

const router = require('../routes/Auth')
const app = express()
app.use(express.json())
app.use('/auth', router)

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
  delete require.cache[require.resolve('../routes/Auth')]
  require.cache[apiPath].exports = originalApi
})

const request = async (path, body) => {
  const response = await fetch(`${baseUrl}/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}

const validRegistration = {
  email: 'player@example.com',
  name: 'Player1',
  password: 'Password1!',
  confirmpassword: 'Password1!',
}

test('registration rejects missing fields', async () => {
  const result = await request('register', {})
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'All fields are required.')
})

test('registration rejects an invalid email', async () => {
  const result = await request('register', { ...validRegistration, email: 'invalid' })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Please enter a valid email address.')
})

test('registration rejects an existing email', async () => {
  API.user.findByEmail = async () => ({ _id: 'existing-user' })
  const result = await request('register', validRegistration)
  assert.equal(result.status, 400)
  assert.match(result.body.message, /already exists/)
})

test('registration rejects usernames outside the allowed length', async (t) => {
  API.user.findByEmail = async () => null

  for (const name of ['Abcd', 'ElevenChars']) {
    await t.test(name, async () => {
      const result = await request('register', { ...validRegistration, name })
      assert.equal(result.status, 400)
      assert.match(result.body.message, /Username must be/)
    })
  }
})

test('registration rejects mismatched passwords', async () => {
  API.user.findByEmail = async () => null
  const result = await request('register', {
    ...validRegistration,
    confirmpassword: 'Different1!',
  })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Passwords do not match.')
})

test('registration rejects passwords shorter than eight characters', async () => {
  API.user.findByEmail = async () => null
  const result = await request('register', {
    ...validRegistration,
    password: 'Ab1!',
    confirmpassword: 'Ab1!',
  })
  assert.equal(result.status, 400)
  assert.match(result.body.message, /at least 8 characters/)
})

test('registration requires a word character and a special character', async (t) => {
  API.user.findByEmail = async () => null

  for (const password of ['!!!!!!!!', 'Password1']) {
    await t.test(password, async () => {
      const result = await request('register', {
        ...validRegistration,
        password,
        confirmpassword: password,
      })
      assert.equal(result.status, 400)
    })
  }
})

test('registration hashes the password and returns a valid token', async () => {
  API.user.findByEmail = async () => null
  let createdUser
  API.user.create = async ({ email, name, password }) => {
    createdUser = {
      _id: 'new-user',
      id: 'new-user',
      email,
      name,
      password,
      displayEmail: '',
      profilePic: null,
      bio: '',
      exp: 0,
    }
    return createdUser
  }

  const result = await request('register', validRegistration)

  assert.equal(result.status, 200)
  assert.equal(result.body.status, 'success')
  assert.equal(result.body.message, 'Registration successful')
  assert.equal(result.body.user._id, 'new-user')
  assert.equal(result.body.user.email, undefined)
  assert.equal(result.body.user.password, undefined)
  assert.deepEqual(result.body.friendRequests, [])
  assert.equal(
    await bcrypt.compare(validRegistration.password, (await API.user.createHash) || ''),
    false
  )
  const decoded = jwt.verify(result.body.token, process.env.SECRET)
  assert.equal(decoded.tokenUser.userId, 'new-user')
  assert.equal(decoded.tokenUser.email, validRegistration.email)
})

test('login rejects missing credentials', async () => {
  const result = await request('login', {})
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'All fields required')
})

test('login rejects an unknown user', async () => {
  API.user.findByEmail = async () => null
  const result = await request('login', { email: 'missing@example.com', password: 'Password1!' })
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'User not found')
})

test('login rejects an incorrect password', async () => {
  API.user.findByEmail = async () => ({
    _id: 'user-1',
    password: await bcrypt.hash('Correct1!', 4),
  })
  const result = await request('login', { email: 'player@example.com', password: 'Wrong1!' })
  assert.equal(result.status, 401)
  assert.equal(result.body.message, 'Incorrect auth info')
})

test('login returns a token and pending friend requests', async () => {
  const password = await bcrypt.hash(validRegistration.password, 4)
  API.user.findByEmail = async () => ({
    _id: 'user-1',
    id: 'user-1',
    email: validRegistration.email,
    name: validRegistration.name,
    password,
  })
  API.friendship.findPending = async () => [{ _id: 'request-1' }]

  const result = await request('login', {
    email: validRegistration.email,
    password: validRegistration.password,
  })

  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Login successful')
  assert.equal(result.body.user.password, undefined)
  assert.equal(result.body.user.email, undefined)
  assert.deepEqual(result.body.friendRequests, [{ _id: 'request-1' }])
  const decoded = jwt.verify(result.body.token, process.env.SECRET)
  assert.equal(decoded.tokenUser.userId, 'user-1')
})

test('authenticated session returns the user and pending friend requests', async () => {
  const token = jwt.sign(
    { tokenUser: { userId: 'user-1', email: 'player@example.com' } },
    process.env.SECRET,
    { expiresIn: '1h' }
  )
  API.user.findById = async () => ({
    _id: 'user-1',
    id: 'user-1',
    name: 'Player1',
    email: 'player@example.com',
    password: 'secret-hash',
  })
  API.friendship.findPending = async () => [{ _id: 'request-2' }]

  const response = await fetch(`${baseUrl}/auth/`, {
    headers: { 'x-auth-token': token },
  })
  const result = await response.json()

  assert.equal(response.status, 200)
  assert.equal(result.message, 'User found')
  assert.equal(result.user.email, undefined)
  assert.equal(result.user.password, undefined)
  assert.deepEqual(result.friendRequests, [{ _id: 'request-2' }])
  assert.equal(result.token, token)
})

test('authenticated session rejects a missing user', async () => {
  const token = jwt.sign({ tokenUser: { userId: 'missing-user' } }, process.env.SECRET, {
    expiresIn: '1h',
  })
  API.user.findById = async () => null

  const response = await fetch(`${baseUrl}/auth/`, {
    headers: { 'x-auth-token': token },
  })
  const result = await response.json()

  assert.equal(response.status, 400)
  assert.equal(result.message, 'User not found')
})

test('authenticated session returns a database error when user lookup fails', async () => {
  const token = jwt.sign({ tokenUser: { userId: 'user-1' } }, process.env.SECRET, {
    expiresIn: '1h',
  })
  API.user.findById = async () => {
    throw new Error('database unavailable')
  }

  const response = await fetch(`${baseUrl}/auth/`, {
    headers: { 'x-auth-token': token },
  })
  const result = await response.json()

  assert.equal(response.status, 500)
  assert.equal(result.message, 'Database error')
})

test('authenticated session rejects requests without a token', async () => {
  const response = await fetch(`${baseUrl}/auth/`)
  const result = await response.json()

  assert.equal(response.status, 401)
  assert.equal(result.msg, 'Authorization denied')
})
