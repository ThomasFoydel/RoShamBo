require('dotenv').config()
const cors = require('cors')
const express = require('express')
const http = require('http')
const jwt = require('jsonwebtoken')
const API = require('./db/API')
const pool = require('./db')
const socketio = require('socket.io')
const apiRoutes = require('./routes')

const app = express()
const auth = require('./middleware/auth')

const allowedOrigins = [process.env.CLIENT_URL]

if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:3000', 'http://127.0.0.1:3000')
}

app.use(cors({ origin: allowedOrigins }))
app.use(express.urlencoded({ extended: true }))
app.use(express.json())

const users = {}
let randomPool = []

let expressServer
let io

const weapons = {
  rock: { beats: ['scissors', 'bird'] },
  paper: { beats: ['tree', 'rock'] },
  scissors: { beats: ['bird', 'paper'] },
  bird: { beats: ['paper', 'tree'] },
  tree: { beats: ['rock', 'scissors'] },
}

pool
  .query('SELECT 1')
  .then(() => {
    expressServer = http.createServer(app)
    io = socketio(expressServer, {
      cors: {
        origin: allowedOrigins,
        methods: ['GET', 'POST'],
      },
    })
    app.set('socketio', io)

    app.use('/api', apiRoutes)

    app.get('/api/messages/:friendId', auth, async (req, res) => {
      const { userId } = req.tokenUser
      const { friendId } = req.params
      try {
        const messages = await API.message.findByUsers(userId, friendId)
        return res.status(200).send({ status: 'success', message: 'Messages found', messages })
      } catch (err) {
        return res
          .status(500)
          .send({ status: 'error', message: 'Database is down, we are working to fix this' })
      }
    })

    app.post('/api/messages', auth, async (req, res) => {
      const { receiver, content } = req.body || {}
      if (!receiver || typeof receiver !== 'string' || !content || typeof content !== 'string') {
        return res
          .status(400)
          .send({ status: 'error', message: 'Receiver and content are required' })
      }
      if (content.length > 500) {
        return res
          .status(400)
          .send({ status: 'error', message: 'Content cannot exceed 500 characters' })
      }
      const sender = req.tokenUser.userId
      try {
        const message = await API.message.create(sender, receiver, content)
        if (users[receiver]) {
          io.to(users[receiver]).emit('chat-message-notification', message)
          io.to(users[receiver]).emit('chat-message', message)
        }
        if (users[sender]) io.to(users[sender]).emit('chat-message', message)
        return res
          .status(201)
          .send({ status: 'success', message: 'Message sent', messageData: message })
      } catch (err) {
        return res
          .status(500)
          .send({ status: 'error', message: 'Database is down, we are working to fix this' })
      }
    })
    io.on('connection', (socket) => {
      const token = socket.handshake.auth?.token || socket.handshake.query.token
      if (!token) return socket.disconnect(true)

      try {
        const decoded = jwt.verify(token, process.env.SECRET)
        const userId = decoded.tokenUser?.userId
        if (!userId) return socket.disconnect(true)

        socket.userId = userId
        users[userId] = socket.id
      } catch {
        return socket.disconnect(true)
      }

      socket.on('join-random-pool', async ({ peerId } = {}) => {
        try {
          if (!socket.userId || typeof peerId !== 'string' || !peerId.trim()) return

          const user = await API.user.findById(socket.userId)
          if (!user) return

          io.to(socket.id).emit('randombattle-pooljoined')
          randomPool = randomPool.filter((entry) => String(entry.userId) !== String(user._id))

          randomPool.push({
            userId: user._id,
            socket,
            socketId: socket.id,
            peerId,
            name: user.name,
          })

          if (randomPool.length > 1) {
            const user1 = randomPool.shift()
            const user2 = randomPool.shift()
            const roomId = `Random${user1.userId}VS${user2.userId}`

            user1.socket.join(roomId)
            user2.socket.join(roomId)

            const sendConnectionSignals = () => {
              io.to(user2.socketId).emit('randombattle-opponentinfo', {
                rando: { userId: user1.userId, name: user1.name },
                roomId,
              })

              io.to(user1.socketId).emit('randombattle-userconnect', {
                roomId,
                rando: {
                  userId: user2.userId,
                  peerId: user2.peerId,
                  name: user2.name,
                },
              })
            }

            const foundBattle = await API.randomBattle.findByRoomId(roomId)

            if (!foundBattle) {
              await API.randomBattle.create(roomId, user1.userId, user2.userId)
            } else {
              await API.randomBattle.initState(roomId, user1.userId, user2.userId)
            }

            sendConnectionSignals()
          }
        } catch (err) {
          console.error('join-random-pool error:', err)
        }
      })

      socket.on('randombattle-connectioncomplete', ({ roomId } = {}) => {
        if (typeof roomId !== 'string' || !socket.rooms.has(roomId)) return

        API.randomBattle
          .findByRoomId(roomId)
          .then((battle) => {
            if (!battle || !battle.participants.map(String).includes(String(socket.userId))) return

            io.to(roomId).emit('randombattle-gamebegin')
          })
          .catch((err) => {
            console.error('randombattle-connectioncomplete error:', err)
          })
      })

      socket.on('randombattle-userchoice', async ({ roomId, userChoice } = {}) => {
        try {
          if (typeof roomId !== 'string' || !socket.rooms.has(roomId) || !weapons[userChoice])
            return

          const battle = await API.randomBattle.findByRoomId(roomId)
          if (
            !battle ||
            !battle.participants.map(String).includes(String(socket.userId)) ||
            !battle.gameState.gameRunning
          )
            return

          const result = await API.randomBattle.throwChoice(
            roomId,
            socket.userId,
            userChoice,
            battle.gameState.round
          )
          if (!result) return

          const { gameState } = result
          const roundChoices = gameState.choices[gameState.round]
          const userIds = Object.keys(roundChoices)

          if (userIds.length !== 2) return

          const [user1, user2] = userIds
          const user1Choice = roundChoices[user1]
          const user2Choice = roundChoices[user2]
          const user1Weapon = weapons[user1Choice]
          const user2Weapon = weapons[user2Choice]

          if (!user1Weapon || !user2Weapon) return

          const outcome = async (winner, loser) => {
            if (!winner && !loser) {
              const updated = await API.randomBattle.roundTie(roomId, Number(gameState.round))
              if (!updated) return

              io.to(roomId).emit('randombattle-roundoutcome', {
                tie: true,
                tieWeapon: user1Choice,
              })
              return
            }

            const damage = 20
            const gameOver = gameState[loser] - damage <= 0
            const health = Math.max(0, gameState[loser] - damage)
            const updated = await API.randomBattle.roundOutcome(
              roomId,
              loser,
              health,
              Number(gameState.round),
              gameOver
            )
            if (!updated) return

            if (gameOver) await API.user.incExp(winner, 5)

            io.to(roomId).emit('randombattle-roundoutcome', {
              winner,
              loser,
              newState: updated.gameState,
              gameOver,
              [user1]: user1Choice,
              [user2]: user2Choice,
            })
          }

          if (user1Weapon.beats.includes(user2Choice)) {
            await outcome(user1, user2)
          } else if (user2Weapon.beats.includes(user1Choice)) {
            await outcome(user2, user1)
          } else {
            await outcome(null, null)
          }
        } catch (err) {
          console.error('randombattle-userchoice error:', err)
        }
      })

      socket.on('randombattle-message', async ({ content, roomId } = {}) => {
        try {
          if (
            typeof content !== 'string' ||
            !content.trim() ||
            content.length > 500 ||
            typeof roomId !== 'string' ||
            !socket.rooms.has(roomId)
          )
            return

          const battle = await API.randomBattle.findByRoomId(roomId)
          if (!battle || !battle.participants.map(String).includes(String(socket.userId))) return

          const user = await API.user.findById(socket.userId)
          if (!user) return

          io.to(roomId).emit('randombattle-message', {
            content: content.trim(),
            name: user.name,
          })
        } catch (err) {
          console.error('randombattle-message error:', err)
        }
      })

      socket.on('leave-randomroom', async (roomId) => {
        try {
          if (typeof roomId !== 'string' || !socket.rooms.has(roomId)) return

          const battle = await API.randomBattle.findByRoomId(roomId)
          if (!battle || !battle.participants.map(String).includes(String(socket.userId))) return

          socket.to(roomId).emit('rando-left-the-building')
          socket.leave(roomId)
        } catch (err) {
          console.error('leave-randomroom error:', err)
        }
      })

      socket.on('randombattle-playagain', async (roomId) => {
        try {
          if (typeof roomId !== 'string' || !socket.rooms.has(roomId)) return

          const roomCount = io.sockets.adapter.rooms.get(roomId)?.size ?? 0
          if (roomCount !== 2) return

          const restarted = await API.randomBattle.restart(roomId, socket.userId)
          if (!restarted) return

          io.to(roomId).emit('randombattle-gamebegin')
        } catch (err) {
          console.error('randombattle-playagain error:', err)
        }
      })

      socket.on('play-again', async (roomId) => {
        try {
          if (typeof roomId !== 'string' || !socket.rooms.has(roomId)) return

          const roomCount = io.sockets.adapter.rooms.get(roomId)?.size ?? 0
          if (roomCount !== 2) return

          const restarted = await API.friendship.battle.restart(roomId, socket.userId)
          if (!restarted) return

          io.to(roomId).emit('game-begin')
        } catch (err) {
          console.error('play-again error:', err)
        }
      })

      socket.on('leave-room', async (roomId) => {
        try {
          if (typeof roomId !== 'string' || !socket.rooms.has(roomId)) return

          const friendship = await API.friendship.findById(roomId)
          if (
            !friendship ||
            friendship.status !== 'accepted' ||
            !friendship.participants.map(String).includes(String(socket.userId))
          )
            return

          socket.leave(roomId)
        } catch (err) {
          console.error('leave-room error:', err)
        }
      })

      socket.on('friendbattle-message', async ({ content, roomId } = {}) => {
        try {
          if (
            typeof content !== 'string' ||
            !content.trim() ||
            content.length > 500 ||
            typeof roomId !== 'string' ||
            !socket.rooms.has(roomId)
          )
            return

          const friendship = await API.friendship.findById(roomId)
          if (
            !friendship ||
            friendship.status !== 'accepted' ||
            !friendship.participants.map(String).includes(String(socket.userId))
          )
            return

          const sender =
            String(socket.userId) === String(friendship.sender._id)
              ? friendship.sender
              : friendship.receiver

          io.to(roomId).emit('friendbattle-message', {
            content: content.trim(),
            name: sender.name,
          })
        } catch (err) {
          console.error('friendbattle-message error:', err)
        }
      })

      socket.on('join-room', async ({ roomId, mySocketId, peerId } = {}) => {
        try {
          if (!socket.userId || typeof roomId !== 'string') return
          if (mySocketId !== socket.id || typeof peerId !== 'string') return

          const friendship = await API.friendship.findById(roomId)
          if (!friendship || friendship.status !== 'accepted') return

          const userId = String(socket.userId)
          const participants = friendship.participants.map(String)
          if (!participants.includes(userId)) return

          const friendId = participants.find((id) => id !== userId)
          if (!friendId) return

          const gameState = friendship.gameState
          if (
            !gameState ||
            typeof gameState.round !== 'number' ||
            !gameState.choices ||
            gameState[userId] === undefined ||
            gameState[friendId] === undefined
          ) {
            await API.friendship.battle.initState(roomId, participants[0], participants[1])
          }

          const alreadyJoined = socket.rooms.has(roomId)
          if (!alreadyJoined) socket.join(roomId)

          const roomCount = io.sockets.adapter.rooms.get(roomId)?.size ?? 0

          if (!alreadyJoined) {
            socket.to(roomId).emit('user-connected', { mySocketId, userId: peerId })
          }

          if (roomCount === 2) {
            const current = await API.friendship.battle.getState(roomId)
            if (!current) return

            if (current.gameState.gameRunning) {
              io.to(roomId).emit('game-resume', current.gameState)
            } else {
              const started = await API.friendship.battle.start(roomId)
              if (started) io.to(roomId).emit('game-begin')
            }
          } else {
            const friendSocketId = users[friendId]
            const friendSocket = io.sockets.sockets.get(friendSocketId)

            if (friendSocket && !friendSocket.rooms.has(roomId)) {
              const isInBattle = [...friendSocket.rooms].some((room) => room !== friendSocket.id)

              if (!isInBattle) {
                const isSender = String(friendship.sender._id) === userId
                io.to(friendSocketId).emit('friendbattle-request', {
                  challengerName: isSender ? friendship.sender.name : friendship.receiver.name,
                  friendshipId: roomId,
                })
              }
            }
          }
        } catch (err) {
          console.error('join-room error:', err)
        }
      })

      socket.on('user-choice', async ({ roomId, userChoice } = {}) => {
        try {
          if (typeof roomId !== 'string' || !socket.rooms.has(roomId) || !weapons[userChoice])
            return

          const userId = socket.userId
          const friendship = await API.friendship.findById(roomId)

          if (
            !friendship ||
            friendship.status !== 'accepted' ||
            !friendship.participants.map(String).includes(String(userId))
          )
            return

          const current = await API.friendship.battle.getState(roomId)
          if (!current || !current.gameState.gameRunning) return

          const result = await API.friendship.battle.throwChoice(
            roomId,
            userId,
            userChoice,
            current.gameState.round
          )
          if (!result) return

          const { gameState } = result
          const roundChoices = gameState.choices[gameState.round]
          const userIds = Object.keys(roundChoices)
          if (userIds.length !== 2) return

          const [user1, user2] = userIds
          const user1Choice = roundChoices[user1]
          const user2Choice = roundChoices[user2]
          const user1Weapon = weapons[user1Choice]
          const user2Weapon = weapons[user2Choice]

          if (!user1Weapon || !user2Weapon) return

          if (user1Weapon.beats.includes(user2Choice)) {
            const winner = user1
            const loser = user2
            const damage = 20
            const gameOver = gameState[loser] - damage <= 0
            const health = Math.max(0, gameState[loser] - damage)
            const updated = await API.friendship.battle.roundOutcome(
              roomId,
              loser,
              health,
              Number(gameState.round),
              gameOver
            )
            if (!updated) return
            if (gameOver) await API.user.incExp(winner, 10)
            io.to(roomId).emit('round-outcome', {
              winner,
              loser,
              newState: updated.gameState,
              gameOver,
              [user1]: user1Choice,
              [user2]: user2Choice,
            })
          } else if (user2Weapon.beats.includes(user1Choice)) {
            const winner = user2
            const loser = user1
            const damage = 20
            const gameOver = gameState[loser] - damage <= 0
            const health = Math.max(0, gameState[loser] - damage)
            const updated = await API.friendship.battle.roundOutcome(
              roomId,
              loser,
              health,
              Number(gameState.round),
              gameOver
            )
            if (!updated) return
            if (gameOver) await API.user.incExp(winner, 10)
            io.to(roomId).emit('round-outcome', {
              winner,
              loser,
              newState: updated.gameState,
              gameOver,
              [user1]: user1Choice,
              [user2]: user2Choice,
            })
          } else {
            const updated = await API.friendship.battle.roundTie(roomId, Number(gameState.round))
            if (!updated) return
            io.to(roomId).emit('round-outcome', {
              tie: true,
              tieWeapon: user1Choice,
            })
          }
        } catch (err) {
          console.error('friendship user-choice error:', err)
        }
      })

      socket.on('disconnect-room', async (socketId) => {
        if (socketId !== socket.id) return

        for (const roomId of [...socket.rooms]) {
          if (roomId === socket.id) continue

          try {
            const friendship = await API.friendship.findById(roomId)
            if (
              friendship &&
              friendship.status === 'accepted' &&
              friendship.participants.map(String).includes(String(socket.userId))
            ) {
              socket.to(roomId).emit('user-disconnected')
            }

            socket.leave(roomId)
          } catch (err) {
            console.error('disconnect-room error:', err)
          }
        }
      })

      socket.on('disconnecting', async () => {
        for (const roomId of socket.rooms) {
          if (roomId === socket.id) continue

          try {
            const battle = await API.randomBattle.findByRoomId(roomId)

            if (battle && battle.participants.map(String).includes(String(socket.userId))) {
              socket.to(roomId).emit('rando-left-the-building')
            }
          } catch (err) {
            console.error('disconnecting error:', err)
          }
        }
      })

      socket.on('disconnect', () => {
        if (users[socket.userId] === socket.id) delete users[socket.userId]

        randomPool = randomPool.filter((entry) => entry.socketId !== socket.id)
      })
    })

    expressServer.on('error', (err) => {
      console.error('HTTP server error:', err)
      shutdown('HTTP server error', 1)
    })

    expressServer.listen(process.env.PORT || 8000)
  })
  .catch((err) => {
    console.error('PostgreSQL connection error:', err)
    shutdown('PostgreSQL connection error', 1)
  })

let shuttingDown = false

const shutdown = async (signal, exitCode = 0) => {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`${signal} received; shutting down`)

  try {
    if (io) {
      await new Promise((resolve) => io.close(resolve))
    } else if (expressServer) {
      await new Promise((resolve) => expressServer.close(resolve))
    }

    await pool.end()
    process.exit(exitCode)
  } catch (err) {
    console.error('Graceful shutdown failed:', err)
    process.exit(1)
  }
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))

module.exports = { users, randomPool }
