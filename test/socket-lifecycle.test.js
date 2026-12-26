const test = require('node:test')
const assert = require('node:assert/strict')
const createHarness = require('./helpers/socket-harness')

test('connection completion starts a random battle only for a participant', async () => {
  let lookups = 0
  const calls = []
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => {
        lookups += 1
        return { participants: ['user-1', 'user-2'] }
      },
      gameStart: async (roomId) => {
        calls.push(roomId)
        return { gameState: { gameRunning: true, round: 0, choices: [] } }
      },
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  socket.join('random-room')

  await socket.trigger('randombattle-connectioncomplete', { roomId: 'other-room' })
  await socket.trigger('randombattle-connectioncomplete', { roomId: 'random-room' })
  await new Promise(setImmediate)

  assert.equal(lookups, 1)
  assert.deepEqual(calls, ['random-room'])
  assert.ok(h.emitted.some((event) => event.event === 'randombattle-gamebegin'))
})

test('joining a friend battle notifies an available friend and resumes when both join', async () => {
  const calls = []
  const friendship = {
    status: 'accepted',
    participants: ['user-1', 'user-2'],
    sender: { _id: 'user-1', name: 'Sender' },
    receiver: { _id: 'user-2', name: 'Receiver' },
    gameState: { round: 0, choices: [], 'user-1': 100, 'user-2': 100 },
  }
  const h = createHarness({
    friendship: {
      findById: async () => friendship,
      battle: {
        getState: async () => ({
          gameState: { gameRunning: true, round: 0 },
        }),
        start: async () => {
          calls.push('start')
          return true
        },
      },
    },
  })
  const first = h.makeSocket('s1', 'user-1')
  const second = h.makeSocket('s2', 'user-2')

  await first.trigger('join-room', {
    roomId: 'friend-room',
    mySocketId: 's1',
    peerId: 'peer-1',
  })

  assert.ok(
    h.emitted.some(
      (event) =>
        event.event === 'friendbattle-request' &&
        event.target === 's2' &&
        event.payload.challengerName === 'Sender'
    )
  )

  await second.trigger('join-room', {
    roomId: 'friend-room',
    mySocketId: 's2',
    peerId: 'peer-2',
  })

  assert.ok(h.emitted.some((event) => event.event === 'game-resume'))
  assert.deepEqual(calls, [])
})

test('joining a friend battle initializes missing state and starts an inactive game', async () => {
  const calls = []
  const friendship = {
    status: 'accepted',
    participants: ['user-1', 'user-2'],
    sender: { _id: 'user-1', name: 'Sender' },
    receiver: { _id: 'user-2', name: 'Receiver' },
    gameState: null,
  }
  const h = createHarness({
    friendship: {
      findById: async () => friendship,
      battle: {
        initState: async (...args) => calls.push(['initState', ...args]),
        getState: async () => ({ gameState: { gameRunning: false } }),
        start: async (...args) => {
          calls.push(['start', ...args])
          return true
        },
      },
    },
  })
  const first = h.makeSocket('s1', 'user-1')
  const second = h.makeSocket('s2', 'user-2')

  await first.trigger('join-room', {
    roomId: 'friend-room',
    mySocketId: 's1',
    peerId: 'peer-1',
  })
  await second.trigger('join-room', {
    roomId: 'friend-room',
    mySocketId: 's2',
    peerId: 'peer-2',
  })

  assert.deepEqual(calls, [
    ['initState', 'friend-room', 'user-1', 'user-2'],
    ['initState', 'friend-room', 'user-1', 'user-2'],
    ['start', 'friend-room'],
  ])
  assert.ok(h.emitted.some((event) => event.event === 'game-begin'))
})

test('random battle leave and restart enforce room membership and room size', async () => {
  const calls = []
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => ({ participants: ['user-1', 'user-2'] }),
      abandon: async () => ({ gameState: { abandoned: true, gameRunning: false } }),
      restart: async (...args) => {
        calls.push(args)
        return true
      },
    },
  })
  const socket = h.makeSocket('s1', 'user-1')

  await socket.trigger('leave-randomroom', 'other-room')
  await socket.trigger('randombattle-playagain', 's1')
  assert.deepEqual(calls, [])

  socket.join('random-room')
  await socket.trigger('leave-randomroom', 'random-room')
  assert.equal(socket.rooms.has('random-room'), false)
  assert.ok(h.emitted.some((event) => event.event === 'rando-left-the-building'))

  socket.join('random-room')
  h.rooms.get('random-room').add('s2')
  await socket.trigger('randombattle-playagain', 'random-room')

  assert.deepEqual(calls, [['random-room', 'user-1']])
  assert.ok(h.emitted.some((event) => event.event === 'randombattle-gamebegin'))
})

test('friend battle restart and leave require two room members and an accepted participant', async () => {
  const calls = []
  const h = createHarness({
    friendship: {
      findById: async () => ({
        status: 'accepted',
        participants: ['user-1', 'user-2'],
      }),
      battle: {
        restart: async (...args) => {
          calls.push(args)
          return true
        },
      },
    },
  })
  const socket = h.makeSocket('s1', 'user-1')

  await socket.trigger('play-again', 's1')
  await socket.trigger('leave-room', 's1')
  assert.deepEqual(calls, [])

  socket.join('friend-room')
  h.rooms.get('friend-room').add('s2')
  await socket.trigger('play-again', 'friend-room')
  await socket.trigger('leave-room', 'friend-room')

  assert.deepEqual(calls, [['friend-room', 'user-1']])
  assert.equal(socket.rooms.has('friend-room'), false)
  assert.ok(h.emitted.some((event) => event.event === 'game-begin'))
})

test('disconnect room events notify friends and random battle opponents', async () => {
  const h = createHarness({
    friendship: {
      findById: async () => ({
        status: 'accepted',
        participants: ['user-1', 'user-2'],
      }),
    },
    randomBattle: {
      findByRoomId: async () => ({ participants: ['user-1', 'user-2'] }),
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  socket.join('friend-room')
  socket.join('random-room')

  await socket.trigger('disconnecting')
  assert.ok(h.emitted.some((event) => event.event === 'rando-opponent-disconnected'))

  await socket.trigger('disconnect-room', 'wrong-socket')
  assert.equal(socket.rooms.has('friend-room'), true)

  await socket.trigger('disconnect-room', 's1')
  assert.equal(socket.rooms.has('friend-room'), false)
  assert.ok(h.emitted.some((event) => event.event === 'user-disconnected'))
})

test('random battle resume rejoins an active match and waits for the opponent', async () => {
  const battle = {
    roomId: 'Randomuser-1VSuser-2',
    participants: ['user-1', 'user-2'],
    gameState: { gameRunning: true, round: 2, choices: [] },
  }
  const h = createHarness({
    randomBattle: { findActiveByUserId: async () => battle },
  })
  const socket = h.makeSocket('s1', 'user-1')

  await socket.trigger('randombattle-resume', { peerId: 'new-peer-1' })

  assert.ok(socket.rooms.has(battle.roomId))
  assert.equal(h.socketState.randomPlayers['user-1'].peerId, 'new-peer-1')
  assert.ok(
    h.emitted.some(
      (event) =>
        event.event === 'randombattle-opponentinfo' && event.payload.waitingForOpponent === true
    )
  )
})

test('random battle resume reconnects both registered peers', async () => {
  const battle = {
    roomId: 'Randomuser-1VSuser-2',
    participants: ['user-1', 'user-2'],
    gameState: { gameRunning: true, round: 2, choices: [] },
  }
  const h = createHarness({
    randomBattle: { findActiveByUserId: async () => battle },
  })
  const first = h.makeSocket('s1', 'user-1')
  const second = h.makeSocket('s2', 'user-2')

  await first.trigger('randombattle-resume', { peerId: 'new-peer-1' })
  await second.trigger('randombattle-resume', { peerId: 'new-peer-2' })

  assert.ok(first.rooms.has(battle.roomId))
  assert.ok(second.rooms.has(battle.roomId))
  assert.ok(
    h.emitted.some(
      (event) =>
        event.event === 'randombattle-userconnect' &&
        event.target === 's1' &&
        event.payload.rando.peerId === 'new-peer-2'
    )
  )
  assert.ok(
    h.emitted.some(
      (event) =>
        event.event === 'randombattle-opponentinfo' &&
        event.target === 's2' &&
        event.payload.rando.userId === 'user-1'
    )
  )
})

test('random battle resume sends authoritative state after peer connection', async () => {
  const gameState = { gameRunning: true, round: 2, choices: [{ 'user-1': 'rock' }] }
  const h = createHarness({
    randomBattle: {
      findByRoomId: async () => ({
        participants: ['user-1', 'user-2'],
        gameState,
      }),
    },
  })
  const socket = h.makeSocket('s1', 'user-1')
  socket.join('random-room')

  await socket.trigger('randombattle-resume-connectioncomplete', { roomId: 'random-room' })

  assert.ok(
    h.emitted.some(
      (event) => event.event === 'randombattle-game-resume' && event.payload.gameState === gameState
    )
  )
})
