const registerRandomBattleHandlers = require('./handlers/randomBattle')
const registerFriendBattleHandlers = require('./handlers/friendBattle')
const registerLifecycleHandlers = require('./handlers/lifecycle')

const registerSocketHandlers = ({ io, API, users, socketState, jwt, secret }) => {
  const weapons = {
    rock: { beats: ['scissors', 'bird'] },
    paper: { beats: ['tree', 'rock'] },
    scissors: { beats: ['bird', 'paper'] },
    bird: { beats: ['paper', 'tree'] },
    tree: { beats: ['rock', 'scissors'] },
  }

  io.on('connection', (socket) => {
    const token = socket.handshake.auth?.token || socket.handshake.query.token
    if (!token) return socket.disconnect(true)

    try {
      const decoded = jwt.verify(token, secret)
      const userId = decoded.tokenUser?.userId
      if (!userId) return socket.disconnect(true)

      socket.userId = userId
      users[userId] = socket.id
    } catch {
      return socket.disconnect(true)
    }

    registerRandomBattleHandlers({ io, socket, API, socketState, weapons })
    registerFriendBattleHandlers({ io, socket, API, users, weapons })

    registerLifecycleHandlers({ socket, API, users, socketState })
  })
}

module.exports = registerSocketHandlers
