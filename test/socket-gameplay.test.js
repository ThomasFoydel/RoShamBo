const test = require('node:test')
const assert = require('node:assert/strict')
const createHarness = require('./helpers/socket-harness')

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
