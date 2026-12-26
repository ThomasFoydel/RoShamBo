const test = require('node:test')
const assert = require('node:assert/strict')
const createHarness = require('./helpers/socket-harness')

test('rejects a connection without a token', () => {
  const h = createHarness()
  const socket = h.makeSocket('s1')
  assert.equal(socket.disconnected, true)
  assert.equal(socket.handlers.size, 0)
  assert.deepEqual(h.users, {})
})

test('rejects an invalid token', () => {
  const socket = createHarness().makeSocket('s1', 'invalid')
  assert.equal(socket.disconnected, true)
})

test('authenticates and registers a valid connection', () => {
  const h = createHarness()
  const socket = h.makeSocket('s1', 'user-1')
  assert.equal(socket.userId, 'user-1')
  assert.equal(h.users['user-1'], 's1')
})

test('matches two users and emits random battle connection details', async () => {
  const h = createHarness()
  const first = h.makeSocket('s1', 'user-1')
  const second = h.makeSocket('s2', 'user-2')

  await first.trigger('join-random-pool', { peerId: 'peer-1' })
  assert.equal(h.socketState.randomPool.length, 1)
  await second.trigger('join-random-pool', { peerId: 'peer-2' })

  const room = 'Randomuser-1VSuser-2'
  assert.equal(h.socketState.randomPool.length, 0)
  assert.ok(first.rooms.has(room))
  assert.ok(second.rooms.has(room))
  assert.ok(h.emitted.some((e) => e.event === 'randombattle-opponentinfo' && e.target === 's2'))
  assert.ok(
    h.emitted.some(
      (e) =>
        e.event === 'randombattle-userconnect' &&
        e.target === 's1' &&
        e.payload.rando.peerId === 'peer-2'
    )
  )
})

test('ignores invalid peer IDs and users that cannot be found', async () => {
  const h = createHarness({ user: { findById: async () => null } })
  const socket = h.makeSocket('s1', 'user-1')
  await socket.trigger('join-random-pool', { peerId: ' ' })
  await socket.trigger('join-random-pool', { peerId: 'peer-1' })
  assert.equal(h.socketState.randomPool.length, 0)
  assert.equal(h.emitted.length, 0)
})

test('rejects random battle choices outside a room or with an invalid weapon', async () => {
  let lookups = 0
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => {
        lookups += 1
        return null
      },
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  await socket.trigger('randombattle-userchoice', { roomId: 'other', userChoice: 'rock' })
  await socket.trigger('randombattle-userchoice', { roomId: 's1', userChoice: 'laser' })
  assert.equal(lookups, 0)
})

test('validates random battle chat and broadcasts trimmed content', async () => {
  let lookups = 0
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => {
        lookups += 1
        return { participants: ['user-1', 'user-2'] }
      },
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  await socket.trigger('randombattle-message', { roomId: 's1', content: ' ' })
  await socket.trigger('randombattle-message', { roomId: 's1', content: 'x'.repeat(501) })
  assert.equal(lookups, 0)

  socket.join('random-room')
  await socket.trigger('randombattle-message', { roomId: 'random-room', content: ' hello ' })
  assert.ok(
    h.emitted.some(
      (e) =>
        e.event === 'randombattle-message' &&
        e.payload.content === 'hello' &&
        e.payload.name === 'User user-1'
    )
  )
})
