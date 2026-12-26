const resolveRound = require('./resolveRound')

const registerFriendBattleHandlers = ({ io, socket, API, users, weapons }) => {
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
      if (typeof roomId !== 'string' || !socket.rooms.has(roomId) || !weapons[userChoice]) return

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
      const outcome = resolveRound(gameState.choices[gameState.round], weapons)
      if (!outcome) return

      const { user1, user2, user1Choice, user2Choice, winner, loser } = outcome

      if (outcome.tie) {
        const updated = await API.friendship.battle.roundTie(roomId, Number(gameState.round))
        if (!updated) return

        io.to(roomId).emit('round-outcome', {
          tie: true,
          tieWeapon: user1Choice,
        })
        return
      }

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
    } catch (err) {
      console.error('friendship user-choice error:', err)
    }
  })
}

module.exports = registerFriendBattleHandlers
