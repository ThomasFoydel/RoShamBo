module.exports = ({ pool, getMessage }) => ({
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
})
