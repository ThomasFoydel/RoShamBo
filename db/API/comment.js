module.exports = ({ pool, getComment }) => ({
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
})
