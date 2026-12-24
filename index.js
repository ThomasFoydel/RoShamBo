require('dotenv').config()
const cors = require('cors')
const express = require('express')
const http = require('http')
const jwt = require('jsonwebtoken')
const API = require('./db/API')
const pool = require('./db')
const socketio = require('socket.io')
const apiRoutes = require('./routes')
const createMessageRouter = require('./routes/Messages')
const registerSocketHandlers = require('./socket/handlers')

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
const socketState = { randomPool: [] }

let expressServer
let io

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

    app.use('/api/messages', createMessageRouter({ API, users, auth }))

    registerSocketHandlers({ io, API, users, socketState, jwt, secret: process.env.SECRET })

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

module.exports = {
  users,
  get randomPool() {
    return socketState.randomPool
  },
}
