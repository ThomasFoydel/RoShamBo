const registerLifecycleHandlers = ({ socket, API, users, socketState }) => {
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
          socket.to(roomId).emit('rando-opponent-disconnected')
        }
      } catch (err) {
        console.error('disconnecting error:', err)
      }
    }
  })

  socket.on('disconnect', () => {
    if (users[socket.userId] === socket.id) delete users[socket.userId]

    socketState.randomPool = socketState.randomPool.filter((entry) => entry.socketId !== socket.id)
    if (socketState.randomPlayers) {
      const connection = socketState.randomPlayers[String(socket.userId)]
      if (connection && connection.socketId === socket.id) {
        delete socketState.randomPlayers[String(socket.userId)]
      }
    }
  })
}

module.exports = registerLifecycleHandlers
