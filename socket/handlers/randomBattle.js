const resolveRound = require('./resolveRound')

const registerRandomBattleHandlers = ({ io, socket, API, socketState, weapons }) => {
  socket.on('join-random-pool', async ({ peerId } = {}) => {
    try {
      if (!socket.userId || typeof peerId !== 'string' || !peerId.trim()) return

      const user = await API.user.findById(socket.userId)
      if (!user) return

      io.to(socket.id).emit('randombattle-pooljoined')
      socketState.randomPool = socketState.randomPool.filter(
        (entry) => String(entry.userId) !== String(user._id)
      )

      socketState.randomPool.push({
        userId: user._id,
        socket,
        socketId: socket.id,
        peerId,
        name: user.name,
      })

      if (socketState.randomPool.length > 1) {
        const user1 = socketState.randomPool.shift()
        const user2 = socketState.randomPool.shift()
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
      if (typeof roomId !== 'string' || !socket.rooms.has(roomId) || !weapons[userChoice]) return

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
      const outcome = resolveRound(gameState.choices[gameState.round], weapons)
      if (!outcome) return

      const { user1, user2, user1Choice, user2Choice, winner, loser } = outcome

      if (outcome.tie) {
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
}

module.exports = registerRandomBattleHandlers
