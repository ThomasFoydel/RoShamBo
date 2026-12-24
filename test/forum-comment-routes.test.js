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
  post: { ...originalApi.post },
  comment: { ...originalApi.comment },
}
require.cache[apiPath].exports = API

const router = require('../routes/Forum/Comments')
const app = express()
app.use(express.json())
app.use('/comments', router)

let server
let baseUrl
const userId = '123e4567-e89b-42d3-a456-426614174000'
const postId = '123e4567-e89b-42d3-a456-426614174001'
const commentId = '123e4567-e89b-42d3-a456-426614174002'
const token = jwt.sign({ tokenUser: { userId } }, process.env.SECRET)

before(async () => {
  server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  delete require.cache[require.resolve('../routes/Forum/Comments')]
  require.cache[apiPath].exports = originalApi
})

const request = async (path, method = 'POST', body, authenticated = true) => {
  const response = await fetch(`${baseUrl}/comments${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(authenticated ? { 'x-auth-token': token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return { status: response.status, body: await response.json() }
}

test('creating a comment returns the created comment', async () => {
  const user = { _id: userId }
  const post = { _id: postId }
  const comment = { _id: commentId, content: 'A comment' }
  API.user.findById = async (id) => {
    assert.equal(id, userId)
    return user
  }
  API.post.findById = async (id) => {
    assert.equal(id, postId)
    return post
  }
  API.comment.create = async (content, authorId, targetPostId) => {
    assert.equal(content, 'A comment')
    assert.equal(authorId, userId)
    assert.equal(targetPostId, postId)
    return comment
  }

  const result = await request('/', 'POST', { content: 'A comment', postId })
  assert.equal(result.status, 201)
  assert.equal(result.body.message, 'Comment created')
  assert.deepEqual(result.body.comment, comment)
})

test('creating a comment requires authentication', async () => {
  const result = await request('/', 'POST', { content: 'A comment', postId }, false)
  assert.equal(result.status, 401)
})

test('creating a comment rejects a missing user', async () => {
  API.user.findById = async () => null
  const result = await request('/', 'POST', { content: 'A comment', postId })
  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'User not found')
})

test('creating a comment rejects a missing post', async () => {
  API.user.findById = async () => ({ _id: userId })
  API.post.findById = async () => null
  const result = await request('/', 'POST', { content: 'A comment', postId })
  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'Post not found')
})

test('creating a comment handles a failed creation', async () => {
  API.user.findById = async () => ({ _id: userId })
  API.post.findById = async () => ({ _id: postId })
  API.comment.create = async () => null
  const result = await request('/', 'POST', { content: 'A comment', postId })
  assert.equal(result.status, 500)
  assert.equal(result.body.message, 'Comment creation failed')
})

test('creating a comment handles database errors', async () => {
  API.user.findById = async () => {
    throw new Error('database unavailable')
  }
  const result = await request('/', 'POST', { content: 'A comment', postId })
  assert.equal(result.status, 500)
})

test('deleting a comment validates its ID', async () => {
  const result = await request('/invalid-id', 'DELETE')
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Invalid comment ID')
})

test('deleting a missing comment returns not found', async () => {
  API.comment.find = async () => null
  const result = await request(`/${commentId}`, 'DELETE')
  assert.equal(result.status, 404)
})

test('deleting another user comment is forbidden', async () => {
  API.comment.find = async () => ({ author: { _id: 'another-user' } })
  const result = await request(`/${commentId}`, 'DELETE')
  assert.equal(result.status, 401)
})

test('deleting an owned comment removes it', async () => {
  const comment = { _id: commentId, author: { _id: userId } }
  API.comment.find = async () => comment
  API.comment.delete = async (id) => {
    assert.equal(id, commentId)
    return comment
  }

  const result = await request(`/${commentId}`, 'DELETE')
  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Comment deleted')
  assert.equal(result.body.commentId, commentId)
})

test('deleting a comment handles a failed deletion', async () => {
  API.comment.find = async () => ({ _id: commentId, author: { _id: userId } })
  API.comment.delete = async () => null
  const result = await request(`/${commentId}`, 'DELETE')
  assert.equal(result.status, 500)
  assert.equal(result.body.message, 'Comment deletion failed')
})

test('deleting a comment handles database errors', async () => {
  API.comment.find = async () => {
    throw new Error('database unavailable')
  }
  const result = await request(`/${commentId}`, 'DELETE')
  assert.equal(result.status, 500)
})
