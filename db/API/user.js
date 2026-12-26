module.exports = ({
  pool,
  withTransaction,
  userColumns,
  authUserColumns,
  mapUser,
  getUser,
  getFriendships,
}) => ({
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
})
