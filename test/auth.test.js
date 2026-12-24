const { test } = require('node:test')
const assert = require('node:assert/strict')
const jwt = require('jsonwebtoken')

const auth = require('../middleware/auth')

process.env.SECRET = 'roshambo-test-secret'

const createResponse = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
    send(body) {
      this.body = body
      return this
    },
  }
  return res
}

test('auth middleware rejects a missing token', () => {
  const req = { header: () => undefined }
  const res = createResponse()
  let nextCalled = false

  auth(req, res, () => {
    nextCalled = true
  })

  assert.equal(res.statusCode, 401)
  assert.deepEqual(res.body, { msg: 'Authorization denied' })
  assert.equal(nextCalled, false)
})

test('auth middleware rejects a malformed token', () => {
  const req = { header: () => 'not-a-valid-token' }
  const res = createResponse()
  let nextCalled = false

  auth(req, res, () => {
    nextCalled = true
  })

  assert.equal(res.statusCode, 401)
  assert.deepEqual(res.body, { msg: 'Authorizaton denied' })
  assert.equal(nextCalled, false)
})

test('auth middleware rejects an expired token', () => {
  const token = jwt.sign({ tokenUser: { userId: 'user-1' } }, process.env.SECRET, {
    expiresIn: '-1s',
  })
  const req = { header: () => token }
  const res = createResponse()
  let nextCalled = false

  auth(req, res, () => {
    nextCalled = true
  })

  assert.equal(res.statusCode, 401)
  assert.deepEqual(res.body, { msg: 'token expired' })
  assert.equal(nextCalled, false)
})

test('auth middleware attaches decoded user data and token', () => {
  const tokenUser = { userId: 'user-1', email: 'user@example.com' }
  const token = jwt.sign({ tokenUser }, process.env.SECRET, { expiresIn: '1h' })
  const req = { header: () => token }
  const res = createResponse()
  let nextCalled = false

  auth(req, res, () => {
    nextCalled = true
  })

  assert.equal(nextCalled, true)
  assert.deepEqual(req.tokenUser, tokenUser)
  assert.equal(req.token, token)
})
