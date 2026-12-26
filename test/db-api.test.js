const { after, before, beforeEach, test } = require('node:test')
const assert = require('node:assert/strict')

const poolPath = require.resolve('../db')
let handler
let queries = []

const execute = async (sql, params) => {
  queries.push({ sql, params })
  return handler(sql, params)
}

const pool = {
  query: execute,
  connect: async () => ({
    query: execute,
    release: () => {
      queries.push({ sql: 'RELEASE', params: [] })
    },
  }),
}

let API

const user = {
  _id: 'user-1',
  name: 'Player',
  email: 'player@example.com',
  displayEmail: true,
  profilePic: null,
  bio: '',
  exp: 0,
}

const friendship = {
  _id: 'friendship-1',
  senderId: 'user-1',
  receiverId: 'user-2',
  status: 'accepted',
  sender: { ...user },
  receiver: { ...user, _id: 'user-2', id: 'user-2' },
}

const setResponses = (...responses) => {
  const pending = [...responses]
  handler = async () => {
    assert.ok(pending.length, 'Unexpected database query')
    return pending.shift()
  }
}

before(() => {
  require.cache[poolPath] = {
    id: poolPath,
    filename: poolPath,
    loaded: true,
    exports: pool,
  }
  API = require('../db/API')
})

beforeEach(() => {
  queries = []
  handler = async () => ({ rows: [], rowCount: 0 })
})

after(() => {
  delete require.cache[require.resolve('../db/API')]
  delete require.cache[poolPath]
})

test('creates a user and maps the returned database row', async () => {
  setResponses({ rows: [user] })
  const result = await API.user.create({
    email: user.email,
    name: user.name,
    password: 'hashed-password',
  })

  assert.equal(result.id, user._id)
  assert.equal(result._id, user._id)
  assert.equal(result.password, undefined)
  assert.deepEqual(queries[0].params, [user.email, user.name, 'hashed-password'])
  assert.match(queries[0].sql, /INSERT INTO users/)
})

test('finds a user by ID and attaches accepted friends', async () => {
  setResponses(
    { rows: [user] },
    { rows: [{ ...friendship, sender: user, receiver: { ...user, _id: 'user-2' } }] }
  )

  const result = await API.user.findById('user-1')

  assert.equal(result.id, 'user-1')
  assert.equal(result.friends.length, 1)
  assert.equal(result.friends[0].id, 'user-2')
  assert.match(queries[1].sql, /status = 'accepted'/)
})

test('returns null when a user ID does not exist', async () => {
  setResponses({ rows: [] })
  assert.equal(await API.user.findById('missing'), null)
  assert.equal(queries.length, 1)
})

test('finds a user by email including the password and friends', async () => {
  setResponses({ rows: [{ ...user, password: 'hashed-password' }] }, { rows: [] })

  const result = await API.user.findByEmail(user.email)

  assert.equal(result.password, 'hashed-password')
  assert.deepEqual(result.friends, [])
  assert.deepEqual(queries[0].params, [user.email])
})

test('returns null when an email does not exist', async () => {
  setResponses({ rows: [] })
  assert.equal(await API.user.findByEmail('missing@example.com'), null)
  assert.equal(queries.length, 1)
})

test('updates only supported profile fields', async () => {
  setResponses({ rows: [{ ...user, name: 'Updated' }] })

  const result = await API.user.updateProfile('user-1', {
    name: 'Updated',
    ignored: 'value',
  })

  assert.equal(result.name, 'Updated')
  assert.deepEqual(queries[0].params, ['user-1', 'Updated'])
  assert.match(queries[0].sql, /name = \$2/)
  assert.doesNotMatch(queries[0].sql, /ignored/)
})

test('returns the current user without querying an empty profile update', async () => {
  setResponses({ rows: [user] })

  const result = await API.user.updateProfile('user-1', { ignored: 'value' })

  assert.equal(result.id, 'user-1')
  assert.match(queries[0].sql, /SELECT/)
  assert.equal(queries.length, 1)
})

test('increments user experience', async () => {
  setResponses({ rows: [{ ...user, exp: 10 }] })

  const result = await API.user.incExp('user-1', 10)

  assert.equal(result.exp, 10)
  assert.deepEqual(queries[0].params, ['user-1', 10])
  assert.match(queries[0].sql, /exp = exp \+ \$2/)
})

test('updates a profile picture transactionally and returns the previous filename', async () => {
  setResponses(
    { rows: [] },
    { rows: [{ profile_pic: 'old.png' }] },
    { rows: [], rowCount: 1 },
    { rows: [] }
  )

  const result = await API.user.updateProfilePicture('user-1', 'new.png')

  assert.equal(result, 'old.png')
  assert.deepEqual(
    queries.map(({ sql }) => sql),
    [
      'BEGIN',
      'SELECT profile_pic FROM users WHERE id = $1 FOR UPDATE',
      'UPDATE users SET profile_pic = $2, updated_at = NOW() WHERE id = $1',
      'COMMIT',
      'RELEASE',
    ]
  )
})

test('returns null and commits when updating a missing profile picture owner', async () => {
  setResponses({ rows: [] }, { rows: [] }, { rows: [] })

  assert.equal(await API.user.updateProfilePicture('missing', 'new.png'), null)
  assert.deepEqual(
    queries.map(({ sql }) => sql),
    ['BEGIN', 'SELECT profile_pic FROM users WHERE id = $1 FOR UPDATE', 'COMMIT', 'RELEASE']
  )
})

test('rolls back a failed profile picture update and releases the client', async () => {
  handler = async (sql) => {
    if (sql === 'BEGIN') return { rows: [] }
    if (sql.startsWith('SELECT')) return { rows: [{ profile_pic: 'old.png' }] }
    if (sql.startsWith('UPDATE')) throw Error('database failure')
    return { rows: [] }
  }

  await assert.rejects(API.user.updateProfilePicture('user-1', 'new.png'), /database failure/)
  assert.ok(queries.some(({ sql }) => sql === 'ROLLBACK'))
  assert.ok(queries.some(({ sql }) => sql === 'RELEASE'))
})

test('creates a message and retrieves its populated sender', async () => {
  setResponses(
    { rows: [{ id: 'message-1' }] },
    { rows: [{ _id: 'message-1', receiver: 'user-2', content: 'Hello', sender: user }] }
  )

  const result = await API.message.create('user-1', 'user-2', 'Hello')

  assert.equal(result.sender.id, 'user-1')
  assert.equal(result.content, 'Hello')
  assert.deepEqual(queries[0].params, ['user-1', 'user-2', 'Hello'])
})

test('finds messages by user and by both participants', async () => {
  setResponses(
    { rows: [{ id: 'message-1' }, { id: 'message-2' }] },
    { rows: [{ _id: 'message-1', sender: user }] },
    { rows: [{ _id: 'message-2', sender: user }] },
    { rows: [{ id: 'message-3' }] },
    { rows: [{ _id: 'message-3', sender: user }] }
  )

  const byUser = await API.message.findByUser('user-1')
  const byUsers = await API.message.findByUsers('user-1', 'user-2')

  assert.equal(byUser.length, 2)
  assert.equal(byUsers.length, 1)
  assert.match(queries[0].sql, /sender_id = \$1 OR receiver_id = \$1/)
  assert.match(queries[3].sql, /ORDER BY created_at ASC/)
})

test('creates and retrieves a post with its populated author', async () => {
  setResponses(
    { rows: [{ id: 'post-1' }] },
    { rows: [{ _id: 'post-1', title: 'Title', author: user }] }
  )

  const result = await API.post.create('Title', 'Content', 'user-1')

  assert.equal(result.author.id, 'user-1')
  assert.equal(result.title, 'Title')
  assert.deepEqual(queries[0].params, ['Title', 'Content', 'user-1'])
})

test('deletes an existing post and returns null for a missing post', async () => {
  setResponses(
    { rows: [{ _id: 'post-1', title: 'Title', author: user }] },
    { rows: [], rowCount: 1 },
    { rows: [] }
  )

  const deleted = await API.post.delete('post-1')
  const missing = await API.post.delete('missing')

  assert.equal(deleted._id, 'post-1')
  assert.equal(missing, null)
  assert.equal(queries.filter(({ sql }) => sql.startsWith('DELETE')).length, 1)
})

test('lists posts with pagination and counts all posts', async () => {
  setResponses(
    { rows: [{ id: 'post-1' }] },
    { rows: [{ _id: 'post-1', title: 'Title', author: null }] },
    { rows: [{ total: 7 }] }
  )

  const posts = await API.post.findAll(5, 10)
  const count = await API.post.count()

  assert.equal(posts.length, 1)
  assert.equal(count, 7)
  assert.deepEqual(queries[0].params, [5, 10])
})

test('lists posts by author and counts that author’s posts', async () => {
  setResponses(
    { rows: [{ id: 'post-1' }] },
    { rows: [{ _id: 'post-1', title: 'Title', author: user }] },
    { rows: [{ total: 2 }] }
  )

  const posts = await API.post.findByAuthor('user-1', 2, 5)
  const count = await API.post.countByAuthor('user-1')

  assert.equal(posts.length, 1)
  assert.equal(count, 2)
  assert.deepEqual(queries[0].params, ['user-1', 2, 5])
  assert.deepEqual(queries[2].params, ['user-1'])
})

test('creates a comment and populates its author', async () => {
  setResponses(
    { rows: [{ id: 'comment-1' }] },
    { rows: [{ _id: 'comment-1', content: 'Hello', author: user }] }
  )

  const result = await API.comment.create('Hello', 'user-1', 'post-1')

  assert.equal(result.author.id, 'user-1')
  assert.equal(result.content, 'Hello')
  assert.deepEqual(queries[0].params, ['Hello', 'user-1', 'post-1'])
})

test('lists comments by post and counts them', async () => {
  setResponses(
    { rows: [{ id: 'comment-1' }] },
    { rows: [{ _id: 'comment-1', content: 'Hello', author: user }] },
    { rows: [{ total: 3 }] }
  )

  const comments = await API.comment.findByPostId('post-1', 1, 10)
  const count = await API.comment.countByPostId('post-1')

  assert.equal(comments.length, 1)
  assert.equal(count, 3)
  assert.deepEqual(queries[0].params, ['post-1', 1, 10])
})

test('deletes an existing comment and returns null when it is missing', async () => {
  setResponses(
    { rows: [{ _id: 'comment-1', content: 'Hello', author: user }] },
    { rows: [], rowCount: 1 },
    { rows: [] }
  )

  assert.equal((await API.comment.delete('comment-1'))._id, 'comment-1')
  assert.equal(await API.comment.delete('missing'), null)
})

test('creates a friendship and maps both participants', async () => {
  setResponses({ rows: [{ id: 'friendship-1' }] }, { rows: [friendship] })

  const result = await API.friendship.create('user-1', 'user-2')

  assert.deepEqual(result.participants, ['user-1', 'user-2'])
  assert.equal(result.sender.id, 'user-1')
  assert.equal(result.receiver.id, 'user-2')
})

test('finds friendships by receiver and by either user pair', async () => {
  setResponses(
    { rows: [{ id: 'friendship-1' }] },
    { rows: [friendship] },
    { rows: [{ id: 'friendship-1' }] },
    { rows: [friendship] }
  )

  const received = await API.friendship.findByReceiver('user-2')
  const betweenUsers = await API.friendship.findByUsers('user-1', 'user-2')

  assert.equal(received.length, 1)
  assert.equal(betweenUsers._id, 'friendship-1')
  assert.match(queries[0].sql, /receiver_id = \$1/)
  assert.match(queries[2].sql, /ORDER BY created_at DESC LIMIT 1/)
})

test('returns null when no friendship exists between users', async () => {
  setResponses({ rows: [] })
  assert.equal(await API.friendship.findByUsers('user-1', 'missing'), null)
})

test('lists accepted friendships and pending requests', async () => {
  setResponses(
    { rows: [{ id: 'friendship-1' }] },
    { rows: [friendship] },
    { rows: [{ id: 'friendship-2' }] },
    { rows: [{ ...friendship, _id: 'friendship-2', status: 'pending' }] }
  )

  const friends = await API.friendship.findFriendlist('user-1')
  const pending = await API.friendship.findPending('user-2')

  assert.equal(friends.length, 1)
  assert.equal(pending.length, 1)
  assert.match(queries[0].sql, /status = 'accepted'/)
  assert.match(queries[2].sql, /status = 'pending'/)
})

test('deletes an existing friendship and returns null for a missing one', async () => {
  setResponses({ rows: [friendship] }, { rows: [], rowCount: 1 }, { rows: [] })

  assert.equal((await API.friendship.delete('friendship-1'))._id, 'friendship-1')
  assert.equal(await API.friendship.delete('missing'), null)
})

test('accepts and rejects only pending friendship requests', async () => {
  setResponses({ rows: [], rowCount: 1 }, { rows: [friendship] }, { rows: [], rowCount: 0 })

  const accepted = await API.friendship.accept('friendship-1')
  const rejected = await API.friendship.reject('friendship-2')

  assert.equal(accepted.status, 'accepted')
  assert.equal(rejected, null)
  assert.match(queries[0].sql, /status = 'accepted'/)
  assert.match(queries[2].sql, /status = 'rejected'/)
})
