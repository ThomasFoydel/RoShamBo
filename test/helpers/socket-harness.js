const assert = require('node:assert/strict')
const registerSocketHandlers = require('../../socket/handlers')

const createHarness = (overrides = {}) => {
  const users = {}
  const emitted = []
  const rooms = new Map()
  const sockets = new Map()
  const socketState = { randomPool: [], randomPlayers: {} }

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

module.exports = createHarness
