const pool = require('../../db')

const withTransaction = async (callback) => {
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    const result = await callback(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Transaction rollback failed:', rollbackError)
    }
    throw err
  } finally {
    client.release()
  }
}

const userColumns = `
  id AS "_id",
  name,
  email,
  display_email AS "displayEmail",
  profile_pic AS "profilePic",
  bio,
  exp,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`

const authUserColumns = `${userColumns}, password`

const mapUser = (row) => (row ? { ...row, id: row._id } : null)

const withUser = (row, user) => ({
  ...row,
  [user]: row[user] ? mapUser(row[user]) : null,
})

const getUser = async (id) => {
  const { rows } = await pool.query(`SELECT ${userColumns} FROM users WHERE id = $1`, [id])
  return mapUser(rows[0])
}

const getFriendships = async (id) => {
  const { rows } = await pool.query(
    `SELECT
       f.id AS "_id",
       f.sender_id AS "senderId",
       f.receiver_id AS "receiverId",
       f.status,
       f.game_state AS "gameState",
       f.created_at AS "createdAt",
       f.updated_at AS "updatedAt",
       json_build_object(
         '_id', s.id,
         'id', s.id,
         'name', s.name,
         'email', s.email,
         'displayEmail', s.display_email,
         'profilePic', s.profile_pic,
         'bio', s.bio,
         'exp', s.exp,
         'createdAt', s.created_at,
         'updatedAt', s.updated_at
       ) AS sender,
       json_build_object(
         '_id', r.id,
         'id', r.id,
         'name', r.name,
         'email', r.email,
         'displayEmail', r.display_email,
         'profilePic', r.profile_pic,
         'bio', r.bio,
         'exp', r.exp,
         'createdAt', r.created_at,
         'updatedAt', r.updated_at
       ) AS receiver
     FROM friendships f
     JOIN users s ON s.id = f.sender_id
     JOIN users r ON r.id = f.receiver_id
     WHERE f.status = 'accepted'
       AND (f.sender_id = $1 OR f.receiver_id = $1)`,
    [id]
  )

  return rows.map((row) => ({
    ...row,
    sender: mapUser(row.sender),
    receiver: mapUser(row.receiver),
    participants: [row.senderId, row.receiverId],
  }))
}

const getFriendship = async (id) => {
  const { rows } = await pool.query(
    `SELECT
       f.id AS "_id",
       f.sender_id AS "senderId",
       f.receiver_id AS "receiverId",
       f.status,
       f.game_state AS "gameState",
       f.created_at AS "createdAt",
       f.updated_at AS "updatedAt",
       json_build_object(
         '_id', s.id,
         'id', s.id,
         'name', s.name,
         'email', s.email,
         'displayEmail', s.display_email,
         'profilePic', s.profile_pic,
         'bio', s.bio,
         'exp', s.exp,
         'createdAt', s.created_at,
         'updatedAt', s.updated_at
       ) AS sender,
       json_build_object(
         '_id', r.id,
         'id', r.id,
         'name', r.name,
         'email', r.email,
         'displayEmail', r.display_email,
         'profilePic', r.profile_pic,
         'bio', r.bio,
         'exp', r.exp,
         'createdAt', r.created_at,
         'updatedAt', r.updated_at
       ) AS receiver
     FROM friendships f
     JOIN users s ON s.id = f.sender_id
     JOIN users r ON r.id = f.receiver_id
     WHERE f.id = $1`,
    [id]
  )

  if (!rows[0]) return null

  const row = rows[0]
  return {
    ...row,
    sender: mapUser(row.sender),
    receiver: mapUser(row.receiver),
    participants: [row.senderId, row.receiverId],
  }
}

const getPost = async (id) => {
  const { rows } = await pool.query(
    `SELECT
       p.id AS "_id",
       p.title,
       p.content,
       p.author_id AS author_id,
       p.created_at AS "createdAt",
       p.updated_at AS "updatedAt",
       CASE WHEN u.id IS NULL THEN NULL ELSE json_build_object(
         '_id', u.id,
         'id', u.id,
         'name', u.name,
         'email', u.email,
         'displayEmail', u.display_email,
         'profilePic', u.profile_pic,
         'bio', u.bio,
         'exp', u.exp,
         'createdAt', u.created_at,
         'updatedAt', u.updated_at
       ) END AS author
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_id
     WHERE p.id = $1`,
    [id]
  )

  if (!rows[0]) return null
  const { author_id, ...post } = rows[0]
  return { ...post, author: mapUser(post.author) }
}

const getComment = async (id) => {
  const { rows } = await pool.query(
    `SELECT
       c.id AS "_id",
       c.content,
       c.author_id AS author_id,
       c.post_id AS post_id,
       c.created_at AS "createdAt",
       c.updated_at AS "updatedAt",
       json_build_object(
         '_id', u.id,
         'id', u.id,
         'name', u.name,
         'email', u.email,
         'displayEmail', u.display_email,
         'profilePic', u.profile_pic,
         'bio', u.bio,
         'exp', u.exp,
         'createdAt', u.created_at,
         'updatedAt', u.updated_at
       ) AS author
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.id = $1`,
    [id]
  )

  if (!rows[0]) return null
  const { author_id, post_id, ...comment } = rows[0]
  return { ...comment, author: mapUser(comment.author) }
}

const getMessage = async (id) => {
  const { rows } = await pool.query(
    `SELECT
       m.id AS "_id",
       m.sender_id AS sender_id,
       m.receiver_id AS receiver,
       m.content,
       m.created_at AS "createdAt",
       m.updated_at AS "updatedAt",
       json_build_object(
         '_id', u.id,
         'id', u.id,
         'name', u.name,
         'email', u.email,
         'displayEmail', u.display_email,
         'profilePic', u.profile_pic,
         'bio', u.bio,
         'exp', u.exp,
         'createdAt', u.created_at,
         'updatedAt', u.updated_at
       ) AS sender
     FROM messages m
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.id = $1`,
    [id]
  )

  if (!rows[0]) return null
  const { sender_id, ...message } = rows[0]
  return { ...message, sender: mapUser(message.sender) }
}

const API = {
  user: {
    create: async ({ email, name, password }) => {
      const { rows } = await pool.query(
        `INSERT INTO users (email, name, password)
         VALUES ($1, $2, $3)
         RETURNING ${userColumns}`,
        [email, name, password]
      )
      return mapUser(rows[0])
    },
    findById: async (id) => {
      const user = await getUser(id)
      if (!user) return null
      return {
        ...user,
        friends: (await getFriendships(id)).map((f) =>
          f.sender._id === id ? f.receiver : f.sender
        ),
      }
    },
    findByEmail: async (email) => {
      const { rows } = await pool.query(`SELECT ${authUserColumns} FROM users WHERE email = $1`, [
        email,
      ])
      if (!rows[0]) return null
      const user = mapUser(rows[0])
      return {
        ...user,
        friends: (await getFriendships(user._id)).map((f) =>
          f.sender._id === user._id ? f.receiver : f.sender
        ),
      }
    },
    updateProfile: async (id, update) => {
      const fields = {
        name: 'name',
        displayEmail: 'display_email',
        profilePic: 'profile_pic',
        bio: 'bio',
      }
      const entries = Object.entries(update).filter(([key]) => fields[key])
      if (!entries.length) return getUser(id)

      const values = entries.map(([, value]) => value)
      const assignments = entries.map(([key], index) => `${fields[key]} = $${index + 2}`)

      const { rows } = await pool.query(
        `UPDATE users
         SET ${assignments.join(', ')}, updated_at = NOW()
         WHERE id = $1
         RETURNING ${userColumns}`,
        [id, ...values]
      )
      return mapUser(rows[0])
    },
    updateProfilePicture: async (id, profilePic) =>
      withTransaction(async (client) => {
        const { rows: previousRows } = await client.query(
          'SELECT profile_pic FROM users WHERE id = $1 FOR UPDATE',
          [id]
        )

        if (!previousRows[0]) return null

        await client.query('UPDATE users SET profile_pic = $2, updated_at = NOW() WHERE id = $1', [
          id,
          profilePic,
        ])

        return previousRows[0].profile_pic
      }),
    incExp: async (id, exp) => {
      const { rows } = await pool.query(
        `UPDATE users SET exp = exp + $2, updated_at = NOW()
         WHERE id = $1 RETURNING ${userColumns}`,
        [id, exp]
      )
      return mapUser(rows[0])
    },
  },
  message: {
    create: async (sender, receiver, content) => {
      const { rows } = await pool.query(
        `INSERT INTO messages (sender_id, receiver_id, content)
         VALUES ($1, $2, $3) RETURNING id`,
        [sender, receiver, content]
      )
      return getMessage(rows[0].id)
    },
    findById: getMessage,
    findByUser: async (userId) => {
      const { rows } = await pool.query(
        `SELECT id FROM messages WHERE sender_id = $1 OR receiver_id = $1`,
        [userId]
      )
      return Promise.all(rows.map(({ id }) => getMessage(id)))
    },
    findByUsers: async (user1, user2) => {
      const { rows } = await pool.query(
        `SELECT id FROM messages
         WHERE (sender_id = $1 AND receiver_id = $2)
            OR (sender_id = $2 AND receiver_id = $1)
         ORDER BY created_at ASC`,
        [user1, user2]
      )
      return Promise.all(rows.map(({ id }) => getMessage(id)))
    },
  },
  post: {
    create: async (title, content, author) => {
      const { rows } = await pool.query(
        `INSERT INTO posts (title, content, author_id)
         VALUES ($1, $2, $3) RETURNING id`,
        [title, content, author]
      )
      return getPost(rows[0].id)
    },
    delete: async (id) => {
      const post = await getPost(id)
      if (!post) return null
      const { rowCount } = await pool.query('DELETE FROM posts WHERE id = $1', [id])
      return rowCount ? post : null
    },
    findById: getPost,
    findAll: async (skip = 0, limit = 20) => {
      const { rows } = await pool.query(
        `SELECT id FROM posts ORDER BY created_at DESC OFFSET $1 LIMIT $2`,
        [skip, limit]
      )
      return Promise.all(rows.map(({ id }) => getPost(id)))
    },
    count: async () => {
      const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM posts')
      return rows[0].total
    },
    findByAuthor: async (author, skip = 0, limit = 20) => {
      const { rows } = await pool.query(
        `SELECT id FROM posts WHERE author_id = $1
         ORDER BY created_at DESC OFFSET $2 LIMIT $3`,
        [author, skip, limit]
      )
      return Promise.all(rows.map(({ id }) => getPost(id)))
    },
    countByAuthor: async (author) => {
      const { rows } = await pool.query(
        'SELECT COUNT(*)::int AS total FROM posts WHERE author_id = $1',
        [author]
      )
      return rows[0].total
    },
  },
  comment: {
    create: async (content, author, post) => {
      const { rows } = await pool.query(
        `INSERT INTO comments (content, author_id, post_id)
         VALUES ($1, $2, $3) RETURNING id`,
        [content, author, post]
      )
      return getComment(rows[0].id)
    },
    find: getComment,
    findByPostId: async (postId, skip = 0, limit = 20) => {
      const { rows } = await pool.query(
        `SELECT id FROM comments WHERE post_id = $1
         ORDER BY created_at ASC OFFSET $2 LIMIT $3`,
        [postId, skip, limit]
      )
      return Promise.all(rows.map(({ id }) => getComment(id)))
    },
    countByPostId: async (postId) => {
      const { rows } = await pool.query(
        'SELECT COUNT(*)::int AS total FROM comments WHERE post_id = $1',
        [postId]
      )
      return rows[0].total
    },
    delete: async (id) => {
      const comment = await getComment(id)
      if (!comment) return null
      const { rowCount } = await pool.query('DELETE FROM comments WHERE id = $1', [id])
      return rowCount ? comment : null
    },
  },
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
  randomBattle: {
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
      return API.randomBattle.findByRoomId(roomId)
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
      return API.randomBattle.findByRoomId(roomId)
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
      return API.randomBattle.findByRoomId(roomId)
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
  },
}

module.exports = API
