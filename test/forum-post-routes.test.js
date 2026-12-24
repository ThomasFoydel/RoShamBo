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
  post: { ...originalApi.post },
  comment: { ...originalApi.comment },
}
require.cache[apiPath].exports = API

const router = require('../routes/Forum/Posts')
const app = express()
app.use(express.json())
app.use('/posts', router)

let server
let baseUrl
const userId = '123e4567-e89b-42d3-a456-426614174000'
const postId = '123e4567-e89b-42d3-a456-426614174001'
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
  delete require.cache[require.resolve('../routes/Forum/Posts')]
  require.cache[apiPath].exports = originalApi
})

const request = async (path, method = 'GET', body, authenticated = false) => {
  const response = await fetch(`${baseUrl}/posts${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(authenticated ? { 'x-auth-token': token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return { status: response.status, body: await response.json() }
}

test('creating a post returns the created post', async () => {
  const post = { _id: postId, title: 'Test post', content: 'Post content' }
  API.post.create = async (title, content, author) => {
    assert.equal(title, 'Test post')
    assert.equal(content, 'Post content')
    assert.equal(author, userId)
    return post
  }

  const result = await request('/', 'POST', { title: post.title, content: post.content }, true)
  assert.equal(result.status, 201)
  assert.equal(result.body.message, 'Post created')
  assert.deepEqual(result.body.post, post)
})

test('creating a post handles database errors', async () => {
  API.post.create = async () => {
    throw new Error('database unavailable')
  }
  const result = await request('/', 'POST', { title: 'Test post', content: 'Content' }, true)
  assert.equal(result.status, 500)
})

test('creating a post requires authentication', async () => {
  const result = await request('/', 'POST', { title: 'Test', content: 'Content' })
  assert.equal(result.status, 401)
})

test('listing posts returns posts and default pagination', async () => {
  const posts = [{ _id: postId }]
  API.post.count = async () => 1
  API.post.findAll = async (skip, limit) => {
    assert.equal(skip, 0)
    assert.equal(limit, 1)
    return posts
  }

  const result = await request('/')
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.posts, posts)
  assert.deepEqual(result.body.pagination, { page: 1, limit: 20, total: 1, pages: 1 })
})

test('listing posts applies requested pagination', async () => {
  API.post.count = async () => 100
  API.post.findAll = async (skip, limit) => {
    assert.equal(skip, 20)
    assert.equal(limit, 10)
    return []
  }

  const result = await request('/?page=3&limit=10')
  assert.equal(result.status, 200)
  assert.equal(result.body.pagination.page, 3)
  assert.equal(result.body.pagination.limit, 10)
})

test('listing posts clamps limits and page numbers', async () => {
  API.post.count = async () => 100
  API.post.findAll = async (skip, limit) => {
    assert.equal(skip, 0)
    assert.equal(limit, 50)
    return []
  }

  const result = await request('/?page=-5&limit=500')
  assert.equal(result.status, 200)
  assert.equal(result.body.pagination.page, 1)
  assert.equal(result.body.pagination.limit, 50)
})

test('listing posts caps the reported total at 100', async () => {
  API.post.count = async () => 150
  API.post.findAll = async () => []
  const result = await request('/')
  assert.equal(result.body.pagination.total, 100)
})

test('listing posts handles database errors', async () => {
  API.post.count = async () => {
    throw new Error('database unavailable')
  }
  const result = await request('/')
  assert.equal(result.status, 500)
})

test('retrieving a post returns it by ID', async () => {
  const post = { _id: postId, title: 'Test post' }
  API.post.findById = async (id) => {
    assert.equal(id, postId)
    return post
  }

  const result = await request(`/${postId}`)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.post, post)
})

test('retrieving a missing post returns not found', async () => {
  API.post.findById = async () => null
  const result = await request(`/${postId}`)
  assert.equal(result.status, 404)
})

test('retrieving a post handles invalid IDs', async () => {
  API.post.findById = async () => {
    throw new Error('invalid UUID')
  }
  const result = await request('/invalid-id')
  assert.equal(result.status, 400)
})

test('retrieving post comments returns comments and pagination', async () => {
  const comments = [{ _id: 'comment-1' }]
  API.post.findById = async () => ({ _id: postId })
  API.comment.findByPostId = async (id, skip, limit) => {
    assert.equal(id, postId)
    assert.equal(skip, 20)
    assert.equal(limit, 10)
    return comments
  }
  API.comment.countByPostId = async () => 21

  const result = await request(`/${postId}/comments?page=3&limit=10`)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.comments, comments)
  assert.deepEqual(result.body.pagination, { page: 3, limit: 10, total: 21, pages: 3 })
})

test('retrieving comments for a missing post returns not found', async () => {
  API.post.findById = async () => null
  const result = await request(`/${postId}/comments`)
  assert.equal(result.status, 404)
})

test('retrieving comments handles database errors', async () => {
  API.post.findById = async () => {
    throw new Error('database unavailable')
  }
  const result = await request(`/${postId}/comments`)
  assert.equal(result.status, 400)
})

test('deleting a missing post returns not found', async () => {
  API.post.findById = async () => null
  const result = await request(`/${postId}`, 'DELETE', undefined, true)
  assert.equal(result.status, 404)
})

test('deleting another user post is forbidden', async () => {
  API.post.findById = async () => ({ author: { _id: 'another-user' } })
  const result = await request(`/${postId}`, 'DELETE', undefined, true)
  assert.equal(result.status, 401)
})

test('deleting an owned post removes it', async () => {
  const post = { _id: postId, author: { _id: userId } }
  API.post.findById = async () => post
  API.post.delete = async (id) => {
    assert.equal(id, postId)
    return post
  }

  const result = await request(`/${postId}`, 'DELETE', undefined, true)
  assert.equal(result.status, 200)
  assert.equal(result.body.message, 'Post deleted')
  assert.equal(result.body.postId, postId)
})

test('deleting a post handles a failed deletion', async () => {
  API.post.findById = async () => ({ _id: postId, author: { _id: userId } })
  API.post.delete = async () => null
  const result = await request(`/${postId}`, 'DELETE', undefined, true)
  assert.equal(result.status, 501)
})

test('deleting a post handles database errors', async () => {
  API.post.findById = async () => {
    throw new Error('database unavailable')
  }
  const result = await request(`/${postId}`, 'DELETE', undefined, true)
  assert.equal(result.status, 500)
})
