const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const http = require('node:http')

const apiPath = require.resolve('../db/API')
const originalApi = require(apiPath)
const API = {
  ...originalApi,
  user: { ...originalApi.user },
  friendship: { ...originalApi.friendship },
  post: { ...originalApi.post },
}
require.cache[apiPath].exports = API

const router = require('../routes/User/Profiles')
const app = express()
app.use('/profiles', router)

let server
let baseUrl

const profileId = '123e4567-e89b-42d3-a456-426614174000'
const userId = '123e4567-e89b-42d3-a456-426614174001'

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

const get = async (path, headers = {}) => {
  const response = await fetch(`${baseUrl}${path}`, { headers })
  return { status: response.status, body: await response.json() }
}

test('profile retrieval works without a requesting user ID', async () => {
  const profile = { _id: profileId, name: 'Player1', friends: [] }
  API.user.findById = async (id) => {
    assert.equal(id, profileId)
    return profile
  }

  const result = await get(`/profiles/${profileId}`)

  assert.equal(result.status, 200)
  assert.equal(result.body.status, 'success')
  assert.deepEqual(result.body.user, profile)
  assert.equal(result.body.friendship, null)
})

test('profile retrieval includes friendship when user ID is supplied', async () => {
  const friendship = { _id: 'friendship-1', status: 'accepted' }
  API.friendship.findByUsers = async (first, second) => {
    assert.equal(first, userId)
    assert.equal(second, profileId)
    return friendship
  }
  API.user.findById = async () => ({ _id: profileId, name: 'Player1' })

  const result = await get(`/profiles/${profileId}`, { userId })

  assert.equal(result.status, 200)
  assert.deepEqual(result.body.friendship, friendship)
})

test('profile retrieval treats null and undefined user IDs as anonymous', async (t) => {
  API.friendship.findByUsers = async () => {
    throw new Error('Should not look up friendship')
  }
  API.user.findById = async () => ({ _id: profileId })

  for (const value of ['null', 'undefined']) {
    await t.test(value, async () => {
      const result = await get(`/profiles/${profileId}`, { userId: value })
      assert.equal(result.status, 200)
      assert.equal(result.body.friendship, null)
    })
  }
})

test('profile retrieval rejects invalid profile and requesting user IDs', async (t) => {
  for (const [name, path, headers] of [
    ['invalid profile ID', '/profiles/not-a-uuid', {}],
    ['invalid user ID', `/profiles/${profileId}`, { userId: 'bad-id' }],
  ]) {
    await t.test(name, async () => {
      const result = await get(path, headers)
      assert.equal(result.status, 400)
      assert.equal(result.body.message, 'Invalid ID(s)')
    })
  }
})

test('profile retrieval returns not found for missing profiles', async () => {
  API.user.findById = async () => null
  const result = await get(`/profiles/${profileId}`)
  assert.equal(result.status, 404)
  assert.equal(result.body.message, 'Profile not found')
})

test('profile retrieval handles database errors', async () => {
  API.user.findById = async () => {
    throw new Error('database unavailable')
  }
  const result = await get(`/profiles/${profileId}`)
  assert.equal(result.status, 500)
  assert.match(result.body.message, /Database is down/)
})

test('profile posts use default pagination', async () => {
  let findArgs
  API.post.findByAuthor = async (...args) => {
    findArgs = args
    return [{ _id: 'post-1' }]
  }
  API.post.countByAuthor = async () => 1

  const result = await get(`/profiles/${profileId}/posts`)

  assert.equal(result.status, 200)
  assert.deepEqual(findArgs, [profileId, 0, 20])
  assert.deepEqual(result.body.pagination, { page: 1, limit: 20, total: 1, pages: 1 })
})

test('profile posts calculate offsets and clamp pagination limits', async (t) => {
  for (const [name, query, expected] of [
    ['requested page and limit', '?page=3&limit=10', [profileId, 20, 10]],
    ['zero page and limit use defaults', '?page=0&limit=0', [profileId, 0, 20]],
    ['maximum limit', '?page=2&limit=100', [profileId, 50, 50]],
    ['invalid pagination values', '?page=abc&limit=abc', [profileId, 0, 20]],
  ]) {
    await t.test(name, async () => {
      let findArgs
      API.post.findByAuthor = async (...args) => {
        findArgs = args
        return []
      }
      API.post.countByAuthor = async () => 75

      const result = await get(`/profiles/${profileId}/posts${query}`)

      assert.equal(result.status, 200)
      assert.deepEqual(findArgs, expected)
      assert.equal(result.body.pagination.pages, Math.ceil(75 / expected[2]))
    })
  }
})

test('profile posts reject invalid profile IDs', async () => {
  const result = await get('/profiles/not-a-uuid/posts')
  assert.equal(result.status, 400)
  assert.equal(result.body.message, 'Invalid profile ID')
})

test('profile posts handle database errors', async () => {
  API.post.findByAuthor = async () => {
    throw new Error('database unavailable')
  }
  API.post.countByAuthor = async () => 0

  const result = await get(`/profiles/${profileId}/posts`)

  assert.equal(result.status, 500)
  assert.match(result.body.message, /Database is down/)
})
