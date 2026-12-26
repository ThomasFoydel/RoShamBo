module.exports = ({ pool, getPost }) => ({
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
})
