module.exports = ({ pool, withTransaction, getFriendship }) => ({
  friendship: {
    create: async (sender, receiver) => {
      const { rows } = await pool.query(
        `INSERT INTO friendships (sender_id, receiver_id)
         VALUES ($1, $2) RETURNING id`,
        [sender, receiver]
      )
      return getFriendship(rows[0].id)
    },
    findById: getFriendship,
    findByReceiver: async (id) => {
      const { rows } = await pool.query('SELECT id FROM friendships WHERE receiver_id = $1', [id])
      return Promise.all(rows.map(({ id }) => getFriendship(id)))
    },
    findByUsers: async (user1, user2) => {
      const { rows } = await pool.query(
        `SELECT id FROM friendships
         WHERE (sender_id = $1 AND receiver_id = $2)
            OR (sender_id = $2 AND receiver_id = $1)
         ORDER BY created_at DESC LIMIT 1`,
        [user1, user2]
      )
      return rows[0] ? getFriendship(rows[0].id) : null
    },
    findFriendlist: async (id) => {
      const { rows } = await pool.query(
        `SELECT id FROM friendships
         WHERE status = 'accepted' AND (sender_id = $1 OR receiver_id = $1)`,
        [id]
      )
      return Promise.all(rows.map(({ id }) => getFriendship(id)))
    },
    findPending: async (id) => {
      const { rows } = await pool.query(
        `SELECT id FROM friendships WHERE status = 'pending' AND receiver_id = $1`,
        [id]
      )
      return Promise.all(rows.map(({ id }) => getFriendship(id)))
    },
    delete: async (id) => {
      const friendship = await getFriendship(id)
      if (!friendship) return null
      await pool.query('DELETE FROM friendships WHERE id = $1', [id])
      return friendship
    },
    accept: async (id) => {
      const { rowCount } = await pool.query(
        "UPDATE friendships SET status = 'accepted', updated_at = NOW() WHERE id = $1 AND status = 'pending'",
        [id]
      )
      return rowCount ? getFriendship(id) : null
    },
    reject: async (id) => {
      const { rowCount } = await pool.query(
        "UPDATE friendships SET status = 'rejected', updated_at = NOW() WHERE id = $1 AND status = 'pending'",
        [id]
      )
      return rowCount ? getFriendship(id) : null
    },
    battle: {
      start: async (id) =>
        withTransaction(async (client) => {
          const { rows } = await client.query(
            'SELECT sender_id, receiver_id, game_state FROM friendships WHERE id = $1 FOR UPDATE',
            [id]
          )
          if (!rows[0]) return null
          if (rows[0].game_state?.gameRunning) return null

          const { sender_id, receiver_id } = rows[0]
          const gameState = {
            [sender_id]: 100,
            [receiver_id]: 100,
            gameRunning: true,
            round: 0,
            choices: [],
          }
          await client.query(
            'UPDATE friendships SET game_state = $1, updated_at = NOW() WHERE id = $2',
            [JSON.stringify(gameState), id]
          )
          return getFriendship(id)
        }),
      getState: async (id) => {
        const friendship = await getFriendship(id)
        return friendship ? { gameState: friendship.gameState } : null
      },
      restart: async (id, userId) =>
        withTransaction(async (client) => {
          const { rows } = await client.query(
            'SELECT sender_id, receiver_id, status, game_state FROM friendships WHERE id = $1 FOR UPDATE',
            [id]
          )
          if (!rows[0]) return null

          const { sender_id, receiver_id, status, game_state } = rows[0]
          const participants = [sender_id, receiver_id]

          if (
            status !== 'accepted' ||
            !participants.map(String).includes(String(userId)) ||
            game_state.gameRunning ||
            game_state.round === 0
          )
            return null

          const gameState = {
            [sender_id]: 100,
            [receiver_id]: 100,
            gameRunning: true,
            round: 0,
            choices: [],
          }

          await client.query(
            'UPDATE friendships SET game_state = $2, updated_at = NOW() WHERE id = $1',
            [id, JSON.stringify(gameState)]
          )

          return { gameState }
        }),
      initState: async (id, user1, user2) => {
        const gameState = {
          gameRunning: false,
          [user1]: 100,
          [user2]: 100,
          round: 0,
          choices: [],
        }
        await pool.query(
          `UPDATE friendships SET game_state = $2, updated_at = NOW() WHERE id = $1`,
          [id, JSON.stringify(gameState)]
        )
        return getFriendship(id)
      },
      throwChoice: async (id, userId, userChoice, round) =>
        withTransaction(async (client) => {
          const { rows } = await client.query(
            'SELECT game_state FROM friendships WHERE id = $1 FOR UPDATE',
            [id]
          )
          if (!rows[0]) return null

          const gameState = rows[0].game_state
          if (
            !gameState.gameRunning ||
            gameState.round !== round ||
            !Object.prototype.hasOwnProperty.call(gameState, userId)
          )
            return null

          const choices = gameState.choices[round] || {}
          if (Object.prototype.hasOwnProperty.call(choices, userId)) return null

          gameState.choices[round] = { ...choices, [userId]: userChoice }

          await client.query(
            'UPDATE friendships SET game_state = $2, updated_at = NOW() WHERE id = $1',
            [id, JSON.stringify(gameState)]
          )

          return { gameState }
        }),
      roundOutcome: async (id, loser, health, round, gameOver) =>
        withTransaction(async (client) => {
          const { rows } = await client.query(
            'SELECT game_state FROM friendships WHERE id = $1 FOR UPDATE',
            [id]
          )
          if (!rows[0]) return null

          const current = rows[0].game_state
          const choices = current.choices[round] || {}
          if (
            !current.gameRunning ||
            current.round !== round ||
            Object.keys(choices).length !== 2 ||
            !Object.prototype.hasOwnProperty.call(current, loser)
          )
            return null

          const gameState = {
            ...current,
            [loser]: health,
            round: round + 1,
            ...(gameOver ? { gameRunning: false } : {}),
          }

          await client.query(
            'UPDATE friendships SET game_state = $2, updated_at = NOW() WHERE id = $1',
            [id, JSON.stringify(gameState)]
          )

          return { gameState }
        }),
      roundTie: async (id, round) =>
        withTransaction(async (client) => {
          const { rows } = await client.query(
            'SELECT game_state FROM friendships WHERE id = $1 FOR UPDATE',
            [id]
          )
          if (!rows[0]) return null

          const current = rows[0].game_state
          const choices = current.choices[round] || {}
          if (!current.gameRunning || current.round !== round || Object.keys(choices).length !== 2)
            return null

          const gameState = { ...current, round: round + 1 }

          await client.query(
            'UPDATE friendships SET game_state = $2, updated_at = NOW() WHERE id = $1',
            [id, JSON.stringify(gameState)]
          )

          return { gameState }
        }),
    },
  },
})
