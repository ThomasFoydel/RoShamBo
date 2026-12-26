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

module.exports = {
  withTransaction,
  userColumns,
  authUserColumns,
  mapUser,
  getUser,
  getFriendships,
  getFriendship,
  getPost,
  getComment,
  getMessage,
}
