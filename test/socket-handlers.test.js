const test = require('node:test')
const assert = require('node:assert/strict')
const registerSocketHandlers = require('../socket/handlers')

const createHarness = (overrides = {}) => {
  const users = {}
  const emitted = []
  const rooms = new Map()
  const sockets = new Map()
  const socketState = { randomPool: [] }

  const io = {
    on(event, handler) {
      if (event === 'connection') this.connect = handler
    },
    to(target) {
      return { emit: (event, payload) => emitted.push({ target, event, payload }) }
    },
    sockets: {
      adapter: { rooms },
      sockets: { get: (id) => sockets.get(id) },
    },
  }

  const API = {
    user: {
      findById: async (id) => ({ _id: id, name: `User ${id}` }),
      incExp: async () => true,
    },
    randomBattle: {
      findByRoomId: async () => null,
      create: async () => true,
      initState: async () => true,
      throwChoice: async () => null,
      roundTie: async () => true,
      roundOutcome: async () => null,
      restart: async () => true,
    },
    friendship: {
      findById: async () => null,
      battle: {
        restart: async () => true,
        initState: async () => true,
        getState: async () => null,
        start: async () => true,
        throwChoice: async () => null,
        roundOutcome: async () => null,
        roundTie: async () => true,
      },
    },
    ...overrides,
  }

  registerSocketHandlers({
    io,
    API,
    users,
    socketState,
    jwt: {
      verify(token, secret) {
        assert.equal(secret, 'test-secret')
        if (token === 'invalid') throw Error('Invalid token')
        return { tokenUser: { userId: token } }
      },
    },
    secret: 'test-secret',
  })

  const makeSocket = (id, token) => {
    const socket = {
      id,
      handshake: { auth: { token }, query: {} },
      rooms: new Set([id]),
      handlers: new Map(),
      disconnected: false,
      on(event, handler) {
        this.handlers.set(event, handler)
      },
      disconnect(value) {
        this.disconnected = value
      },
      join(room) {
        this.rooms.add(room)
        if (!rooms.has(room)) rooms.set(room, new Set())
        rooms.get(room).add(id)
      },
      leave(room) {
        this.rooms.delete(room)
        rooms.get(room)?.delete(id)
        if (rooms.get(room)?.size === 0) rooms.delete(room)
      },
      to(target) {
        return { emit: (event, payload) => emitted.push({ target, event, payload, from: id }) }
      },
      async trigger(event, payload) {
        assert.ok(this.handlers.has(event), `Missing handler: ${event}`)
        return this.handlers.get(event)(payload)
      },
    }
    rooms.set(id, new Set([id]))
    sockets.set(id, socket)
    io.connect(socket)
    return socket
  }

  return { API, emitted, makeSocket, rooms, socketState, users }
}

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

test('friend battle chat requires an accepted participant', async () => {
  const friendship = {
    status: 'accepted',
    participants: ['user-1', 'user-2'],
    sender: { _id: 'user-1', name: 'Sender' },
    receiver: { _id: 'user-2', name: 'Receiver' },
  }
  const h = createHarness({ friendship: { findById: async () => friendship } })
  const socket = h.makeSocket('s1', 'user-1')
  await socket.trigger('friendbattle-message', { roomId: 's1', content: ' hello ' })
  assert.ok(
    h.emitted.some(
      (e) =>
        e.event === 'friendbattle-message' &&
        e.payload.name === 'Sender' &&
        e.payload.content === 'hello'
    )
  )
})

test('disconnect removes the socket mapping and matchmaking entry', async () => {
  const h = createHarness()
  const socket = h.makeSocket('s1', 'user-1')
  h.socketState.randomPool.push({ socketId: 's1', userId: 'user-1' })
  await socket.trigger('disconnect')
  assert.equal(h.users['user-1'], undefined)
  assert.equal(h.socketState.randomPool.length, 0)
})

test('disconnect does not remove a newer socket mapping for the same user', async () => {
  const h = createHarness()
  const oldSocket = h.makeSocket('old', 'user-1')
  h.makeSocket('new', 'user-1')
  await oldSocket.trigger('disconnect')
  assert.equal(h.users['user-1'], 'new')
})

test('random battle resolves a winning choice and awards experience on game over', async () => {
  const calls = []
  const gameState = {
    'user-1': 100,
    'user-2': 20,
    gameRunning: true,
    round: 0,
    choices: [{ 'user-1': 'rock', 'user-2': 'scissors' }],
  }
  const updatedState = { ...gameState, 'user-2': 0, gameRunning: false, round: 1 }
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => ({ participants: ['user-1', 'user-2'], gameState }),
      throwChoice: async (...args) => {
        calls.push(['throwChoice', ...args])
        return { gameState }
      },
      roundOutcome: async (...args) => {
        calls.push(['roundOutcome', ...args])
        return { gameState: updatedState }
      },
    },
    user: {
      findById: async (id) => ({ _id: id, name: `User ${id}` }),
      incExp: async (...args) => calls.push(['incExp', ...args]),
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  socket.join('random-room')

  await socket.trigger('randombattle-userchoice', {
    roomId: 'random-room',
    userChoice: 'rock',
  })

  assert.deepEqual(calls, [
    ['throwChoice', 'random-room', 'user-1', 'rock', 0],
    ['roundOutcome', 'random-room', 'user-2', 0, 0, true],
    ['incExp', 'user-1', 5],
  ])
  assert.ok(
    h.emitted.some(
      (e) =>
        e.event === 'randombattle-roundoutcome' &&
        e.payload.winner === 'user-1' &&
        e.payload.gameOver
    )
  )
})

test('random battle rejects a choice from a nonparticipant', async () => {
  let choices = 0
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => ({
        participants: ['user-2', 'user-3'],
        gameState: { gameRunning: true, round: 0 },
      }),
      throwChoice: async () => {
        choices += 1
        return null
      },
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  socket.join('random-room')

  await socket.trigger('randombattle-userchoice', {
    roomId: 'random-room',
    userChoice: 'rock',
  })

  assert.equal(choices, 0)
  assert.equal(h.emitted.length, 0)
})

test('friend battle resolves a winning choice and awards experience on game over', async () => {
  const calls = []
  const friendship = {
    status: 'accepted',
    participants: ['user-1', 'user-2'],
  }
  const gameState = {
    'user-1': 100,
    'user-2': 20,
    gameRunning: true,
    round: 0,
    choices: [{ 'user-1': 'rock', 'user-2': 'scissors' }],
  }
  const updatedState = { ...gameState, 'user-2': 0, gameRunning: false, round: 1 }
  const h = createHarness({
    friendship: {
      findById: async () => friendship,
      battle: {
        getState: async () => ({ gameState }),
        throwChoice: async (...args) => {
          calls.push(['throwChoice', ...args])
          return { gameState }
        },
        roundOutcome: async (...args) => {
          calls.push(['roundOutcome', ...args])
          return { gameState: updatedState }
        },
      },
    },
    user: {
      findById: async (id) => ({ _id: id, name: `User ${id}` }),
      incExp: async (...args) => calls.push(['incExp', ...args]),
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  socket.join('friend-room')

  await socket.trigger('user-choice', {
    roomId: 'friend-room',
    userChoice: 'rock',
  })

  assert.deepEqual(calls, [
    ['throwChoice', 'friend-room', 'user-1', 'rock', 0],
    ['roundOutcome', 'friend-room', 'user-2', 0, 0, true],
    ['incExp', 'user-1', 10],
  ])
  assert.ok(
    h.emitted.some(
      (e) => e.event === 'round-outcome' && e.payload.winner === 'user-1' && e.payload.gameOver
    )
  )
})

test('friend battle rejects choices from nonparticipants and pending friendships', async (t) => {
  for (const friendship of [
    { status: 'accepted', participants: ['user-2', 'user-3'] },
    { status: 'pending', participants: ['user-1', 'user-2'] },
  ]) {
    await t.test(
      friendship.status === 'pending' ? 'pending friendship' : 'nonparticipant',
      async () => {
        let stateLookups = 0
        const h = createHarness({
          friendship: {
            findById: async () => friendship,
            battle: {
              getState: async () => {
                stateLookups += 1
                return { gameState: { gameRunning: true } }
              },
            },
          },
        })
        const socket = h.makeSocket('s1', 'user-1')
        socket.join('friend-room')

        await socket.trigger('user-choice', {
          roomId: 'friend-room',
          userChoice: 'rock',
        })

        assert.equal(stateLookups, 0)
        assert.equal(h.emitted.length, 0)
      }
    )
  }
})
