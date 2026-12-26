module.exports = ({ pool, withTransaction }) => {
  const randomBattle = {
    create: async (roomId, user1, user2) => {
      const gameState = {
        [user1]: 100,
        [user2]: 100,
        gameRunning: false,
        round: 0,
        choices: [],
      }
      const { rows } = await pool.query(
        `INSERT INTO random_battles
         (room_id, participant_one_id, participant_two_id, game_state)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [roomId, user1, user2, JSON.stringify(gameState)]
      )
      return randomBattle.findByRoomId(roomId)
    },
    initState: async (roomId, user1, user2) => {
      const gameState = {
        [user1]: 100,
        [user2]: 100,
        gameRunning: false,
        round: 0,
        choices: [],
      }
      await pool.query(
        `UPDATE random_battles SET game_state = $2, updated_at = NOW() WHERE room_id = $1`,
        [roomId, JSON.stringify(gameState)]
      )
      return randomBattle.findByRoomId(roomId)
    },
    restart: async (roomId, userId) =>
      withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT participant_one_id, participant_two_id, game_state FROM random_battles WHERE room_id = $1 FOR UPDATE',
          [roomId]
        )
        if (!rows[0]) return null

        const { participant_one_id, participant_two_id, game_state } = rows[0]
        const participants = [participant_one_id, participant_two_id]

        if (
          !participants.map(String).includes(String(userId)) ||
          game_state.gameRunning ||
          game_state.abandoned ||
          game_state.round === 0
        )
          return null

        const gameState = {
          [participant_one_id]: 100,
          [participant_two_id]: 100,
          gameRunning: true,
          round: 0,
          choices: [],
        }

        await client.query(
          'UPDATE random_battles SET game_state = $2, updated_at = NOW() WHERE room_id = $1',
          [roomId, JSON.stringify(gameState)]
        )

        return { gameState }
      }),
    findActiveByUserId: async (userId) => {
      const { rows } = await pool.query(
        `SELECT id AS "_id", room_id AS "roomId",
         participant_one_id, participant_two_id, game_state AS "gameState",
         created_at AS "createdAt", updated_at AS "updatedAt"
         FROM random_battles
         WHERE (participant_one_id = $1 OR participant_two_id = $1)
         AND COALESCE((game_state->>'abandoned')::boolean, false) = false
         AND (
           game_state->>'gameRunning' = 'true'
           OR COALESCE((game_state->>'round')::integer, 0) = 0
         )
         ORDER BY updated_at DESC
         LIMIT 1`,
        [userId]
      )
      if (!rows[0]) return null
      const row = rows[0]
      return {
        ...row,
        participants: [row.participant_one_id, row.participant_two_id],
      }
    },
    abandon: async (roomId, userId) =>
      withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT participant_one_id, participant_two_id, game_state FROM random_battles WHERE room_id = $1 FOR UPDATE',
          [roomId]
        )
        if (!rows[0]) return null

        const { participant_one_id, participant_two_id, game_state } = rows[0]
        if (![participant_one_id, participant_two_id].map(String).includes(String(userId))) {
          return null
        }

        if (game_state.abandoned || (!game_state.gameRunning && game_state.round !== 0)) {
          return null
        }

        const nextState = { ...game_state, gameRunning: false, abandoned: true }
        await client.query(
          'UPDATE random_battles SET game_state = $2, updated_at = NOW() WHERE room_id = $1',
          [roomId, JSON.stringify(nextState)]
        )
        return { gameState: nextState }
      }),
    findByRoomId: async (roomId) => {
      const { rows } = await pool.query(
        `SELECT id AS "_id", room_id AS "roomId",
         participant_one_id, participant_two_id, game_state AS "gameState",
         created_at AS "createdAt", updated_at AS "updatedAt"
         FROM random_battles WHERE room_id = $1`,
        [roomId]
      )
      if (!rows[0]) return null
      const row = rows[0]
      return {
        ...row,
        participants: [row.participant_one_id, row.participant_two_id],
      }
    },
    gameStart: async (roomId) => {
      await pool.query(
        `UPDATE random_battles SET game_state = jsonb_set(game_state, '{gameRunning}', 'true'::jsonb),
         updated_at = NOW() WHERE room_id = $1`,
        [roomId]
      )
      return randomBattle.findByRoomId(roomId)
    },
    throwChoice: async (roomId, userId, userChoice, round) =>
      withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT participant_one_id, participant_two_id, game_state FROM random_battles WHERE room_id = $1 FOR UPDATE',
          [roomId]
        )
        if (!rows[0]) return null

        const gameState = rows[0].game_state
        const participants = [rows[0].participant_one_id, rows[0].participant_two_id]

        if (
          !gameState.gameRunning ||
          gameState.round !== round ||
          !participants.map(String).includes(String(userId))
        )
          return null

        const choices = gameState.choices[round] || {}
        if (Object.prototype.hasOwnProperty.call(choices, userId)) return null

        gameState.choices[round] = { ...choices, [userId]: userChoice }

        await client.query(
          'UPDATE random_battles SET game_state = $2, updated_at = NOW() WHERE room_id = $1',
          [roomId, JSON.stringify(gameState)]
        )

        return { gameState }
      }),
    roundOutcome: async (roomId, loser, health, round, gameOver) =>
      withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT participant_one_id, participant_two_id, game_state FROM random_battles WHERE room_id = $1 FOR UPDATE',
          [roomId]
        )
        if (!rows[0]) return null

        const current = rows[0].game_state
        const choices = current.choices[round] || {}
        const participants = [rows[0].participant_one_id, rows[0].participant_two_id]

        if (
          !current.gameRunning ||
          current.round !== round ||
          Object.keys(choices).length !== 2 ||
          !participants.map(String).includes(String(loser))
        )
          return null

        const gameState = {
          ...current,
          [loser]: health,
          round: round + 1,
          ...(gameOver ? { gameRunning: false } : {}),
        }

        await client.query(
          'UPDATE random_battles SET game_state = $2, updated_at = NOW() WHERE room_id = $1',
          [roomId, JSON.stringify(gameState)]
        )

        return { gameState }
      }),
    roundTie: async (roomId, round) =>
      withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT game_state FROM random_battles WHERE room_id = $1 FOR UPDATE',
          [roomId]
        )
        if (!rows[0]) return null

        const current = rows[0].game_state
        const choices = current.choices[round] || {}
        if (!current.gameRunning || current.round !== round || Object.keys(choices).length !== 2)
          return null

        const gameState = { ...current, round: round + 1 }

        await client.query(
          'UPDATE random_battles SET game_state = $2, updated_at = NOW() WHERE room_id = $1',
          [roomId, JSON.stringify(gameState)]
        )

        return { gameState }
      }),
  }
  return { randomBattle }
}
