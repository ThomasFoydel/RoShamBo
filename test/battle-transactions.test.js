const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')

const poolPath = require.resolve('../db')
const pool = {
  query: async () => ({ rows: [] }),
  connect: async () => client,
}

let client
let API

before(() => {
  require.cache[poolPath] = {
    id: poolPath,
    filename: poolPath,
    loaded: true,
    exports: pool,
  }
  API = require('../db/API')
})

after(() => {
  delete require.cache[require.resolve('../db/API')]
  delete require.cache[poolPath]
})

test('battle transactions roll back when a database query fails', async () => {
  const error = new Error('Database update failed')
  const queries = []

  client = {
    query: async (sql) => {
      queries.push(sql)
      if (sql.startsWith('SELECT')) {
        return {
          rows: [
            {
              game_state: {
                player1: 100,
                player2: 100,
                gameRunning: true,
                round: 0,
                choices: [],
              },
            },
          ],
        }
      }
      if (sql.startsWith('UPDATE')) throw error
      return { rows: [] }
    },
    release: () => {
      queries.push('RELEASE')
    },
  }

  await assert.rejects(
    API.friendship.battle.throwChoice('friendship-1', 'player1', 'rock', 0),
    error
  )

  assert.deepEqual(queries, [
    'BEGIN',
    'SELECT game_state FROM friendships WHERE id = $1 FOR UPDATE',
    'UPDATE friendships SET game_state = $2, updated_at = NOW() WHERE id = $1',
    'ROLLBACK',
    'RELEASE',
  ])
})

test('random battle active-match lookup returns only resumable participant matches', async (t) => {
  const row = {
    _id: 'battle-1',
    roomId: 'room-1',
    participant_one_id: 'player1',
    participant_two_id: 'player2',
    gameState: { gameRunning: true, round: 2, choices: [] },
  }

  await t.test('returns the active match and both participants', async () => {
    let query
    pool.query = async (sql, params) => {
      query = { sql, params }
      return { rows: [row] }
    }

    const result = await API.randomBattle.findActiveByUserId('player1')

    assert.deepEqual(result.participants, ['player1', 'player2'])
    assert.equal(result.roomId, 'room-1')
    assert.equal(query.params[0], 'player1')
    assert.match(query.sql, /abandoned/)
    assert.match(query.sql, /gameRunning/)
  })

  await t.test('returns null when no active match exists', async () => {
    pool.query = async () => ({ rows: [] })
    assert.equal(await API.randomBattle.findActiveByUserId('player1'), null)
  })
})

test('random battle abandonment requires a participant and marks the match abandoned', async (t) => {
  const initialState = {
    player1: 100,
    player2: 80,
    gameRunning: true,
    round: 1,
    choices: [],
  }

  const runAbandon = async (userId, state = initialState) => {
    const queries = []
    client = {
      query: async (sql, params) => {
        queries.push({ sql, params })
        if (sql.startsWith('SELECT')) {
          return {
            rows: [
              {
                participant_one_id: 'player1',
                participant_two_id: 'player2',
                game_state: state,
              },
            ],
          }
        }
        return { rows: [], rowCount: 1 }
      },
      release: () => {},
    }
    const result = await API.randomBattle.abandon('room-1', userId)
    return { result, queries }
  }

  await t.test('marks an active match abandoned for a participant', async () => {
    const { result, queries } = await runAbandon('player1')
    assert.equal(result.gameState.gameRunning, false)
    assert.equal(result.gameState.abandoned, true)
    assert.equal(queries.filter(({ sql }) => sql.startsWith('UPDATE')).length, 1)
  })

  await t.test('rejects a nonparticipant without updating', async () => {
    const { result, queries } = await runAbandon('player3')
    assert.equal(result, null)
    assert.equal(
      queries.some(({ sql }) => sql.startsWith('UPDATE')),
      false
    )
  })

  await t.test('does not abandon a completed match', async () => {
    const { result, queries } = await runAbandon('player1', {
      ...initialState,
      gameRunning: false,
      round: 3,
    })
    assert.equal(result, null)
    assert.equal(
      queries.some(({ sql }) => sql.startsWith('UPDATE')),
      false
    )
  })
})
