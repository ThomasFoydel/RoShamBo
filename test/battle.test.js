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

test('friend battle accepts a valid choice and commits the updated state', async () => {
  const gameState = {
    player1: 100,
    player2: 100,
    gameRunning: true,
    round: 0,
    choices: [],
  }
  const queries = []

  client = {
    query: async (sql, params) => {
      queries.push({ sql, params })

      if (sql.startsWith('SELECT')) {
        return { rows: [{ game_state: gameState }] }
      }

      return { rows: [], rowCount: 1 }
    },
    release: () => {},
  }

  const result = await API.friendship.battle.throwChoice('friendship-1', 'player1', 'rock', 0)

  assert.deepEqual(result.gameState.choices[0], { player1: 'rock' })
  assert.equal(queries.length, 4)
  assert.equal(queries[0].sql, 'BEGIN')
  assert.match(queries[1].sql, /SELECT game_state/)
  assert.match(queries[2].sql, /UPDATE friendships/)
  assert.equal(queries[2].params[0], 'friendship-1')
  assert.equal(JSON.parse(queries[2].params[1]).choices[0].player1, 'rock')
  assert.equal(queries[3].sql, 'COMMIT')
})

test('friend battle rejects invalid choices without updating state', async (t) => {
  const cases = [
    {
      name: 'inactive game',
      gameState: { player1: 100, player2: 100, gameRunning: false, round: 0, choices: [] },
      userId: 'player1',
      round: 0,
    },
    {
      name: 'stale round',
      gameState: { player1: 100, player2: 100, gameRunning: true, round: 1, choices: [] },
      userId: 'player1',
      round: 0,
    },
    {
      name: 'nonparticipant',
      gameState: { player1: 100, player2: 100, gameRunning: true, round: 0, choices: [] },
      userId: 'player3',
      round: 0,
    },
    {
      name: 'duplicate choice',
      gameState: {
        player1: 100,
        player2: 100,
        gameRunning: true,
        round: 0,
        choices: [{ player1: 'rock' }],
      },
      userId: 'player1',
      round: 0,
    },
  ]

  for (const scenario of cases) {
    await t.test(scenario.name, async () => {
      const queries = []
      client = {
        query: async (sql) => {
          queries.push(sql)
          if (sql.startsWith('SELECT')) return { rows: [{ game_state: scenario.gameState }] }
          return { rows: [] }
        },
        release: () => {},
      }

      const result = await API.friendship.battle.throwChoice(
        'friendship-1',
        scenario.userId,
        'paper',
        scenario.round
      )

      assert.equal(result, null)
      assert.deepEqual(queries, ['BEGIN', queries[1], 'COMMIT'])
      assert.match(queries[1], /SELECT game_state/)
    })
  }
})

test('friend battle resolves a round only after both players choose', async (t) => {
  const baseState = {
    player1: 100,
    player2: 100,
    gameRunning: true,
    round: 0,
    choices: [{ player1: 'rock' }],
  }

  await t.test('rejects an outcome when only one player has chosen', async () => {
    const queries = []
    client = {
      query: async (sql) => {
        queries.push(sql)
        if (sql.startsWith('SELECT')) return { rows: [{ game_state: baseState }] }
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.friendship.battle.roundOutcome('friendship-1', 'player2', 80, 0, false)

    assert.equal(result, null)
    assert.equal(
      queries.some((sql) => sql.startsWith('UPDATE')),
      false
    )
  })

  await t.test('updates loser health and advances the round', async () => {
    const gameState = {
      ...baseState,
      choices: [{ player1: 'rock', player2: 'scissors' }],
    }
    const queries = []
    client = {
      query: async (sql, params) => {
        queries.push({ sql, params })
        if (sql.startsWith('SELECT')) return { rows: [{ game_state: gameState }] }
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.friendship.battle.roundOutcome('friendship-1', 'player2', 70, 0, false)

    assert.equal(result.gameState.player2, 70)
    assert.equal(result.gameState.round, 1)
    assert.equal(result.gameState.gameRunning, true)
    assert.equal(queries.filter(({ sql }) => sql.startsWith('UPDATE')).length, 1)
  })
})

test('friend battle handles ties and completed games', async (t) => {
  const gameState = {
    player1: 80,
    player2: 100,
    gameRunning: true,
    round: 2,
    choices: [null, null, { player1: 'rock', player2: 'rock' }],
  }

  await t.test('tie advances the round without changing health', async () => {
    let updatedState
    client = {
      query: async (sql, params) => {
        if (sql.startsWith('SELECT')) return { rows: [{ game_state: gameState }] }
        if (sql.startsWith('UPDATE')) updatedState = JSON.parse(params[1])
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.friendship.battle.roundTie('friendship-1', 2)

    assert.equal(result.gameState.round, 3)
    assert.equal(result.gameState.player1, 80)
    assert.equal(result.gameState.player2, 100)
    assert.equal(result.gameState.gameRunning, true)
    assert.deepEqual(updatedState, result.gameState)
  })

  await t.test('game-over outcome stops the battle', async () => {
    const finalState = {
      ...gameState,
      choices: [null, null, { player1: 'rock', player2: 'scissors' }],
    }
    client = {
      query: async (sql) => {
        if (sql.startsWith('SELECT')) return { rows: [{ game_state: finalState }] }
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.friendship.battle.roundOutcome('friendship-1', 'player2', 0, 2, true)

    assert.equal(result.gameState.player2, 0)
    assert.equal(result.gameState.round, 3)
    assert.equal(result.gameState.gameRunning, false)
  })
})

test('friend battle restart enforces participation and game-state rules', async (t) => {
  const completedState = {
    player1: 0,
    player2: 70,
    gameRunning: false,
    round: 3,
    choices: [],
  }

  const runRestart = async ({
    status = 'accepted',
    userId = 'player1',
    state = completedState,
  }) => {
    let updatedState
    client = {
      query: async (sql, params) => {
        if (sql.startsWith('SELECT')) {
          return {
            rows: [
              {
                sender_id: 'player1',
                receiver_id: 'player2',
                status,
                game_state: state,
              },
            ],
          }
        }
        if (sql.startsWith('UPDATE')) updatedState = JSON.parse(params[1])
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.friendship.battle.restart('friendship-1', userId)
    return { result, updatedState }
  }

  await t.test('restarts a completed game for an accepted participant', async () => {
    const { result, updatedState } = await runRestart({})

    assert.equal(result.gameState.player1, 100)
    assert.equal(result.gameState.player2, 100)
    assert.equal(result.gameState.gameRunning, true)
    assert.equal(result.gameState.round, 0)
    assert.deepEqual(result.gameState.choices, [])
    assert.deepEqual(updatedState, result.gameState)
  })

  for (const scenario of [
    { name: 'rejects a nonparticipant', userId: 'player3' },
    { name: 'rejects a pending friendship', status: 'pending' },
    { name: 'rejects a running game', state: { ...completedState, gameRunning: true } },
    { name: 'rejects a game that has not started', state: { ...completedState, round: 0 } },
  ]) {
    await t.test(scenario.name, async () => {
      const { result, updatedState } = await runRestart(scenario)
      assert.equal(result, null)
      assert.equal(updatedState, undefined)
    })
  }
})

test('random battle accepts valid choices and rejects invalid submissions', async (t) => {
  const baseState = {
    player1: 100,
    player2: 100,
    gameRunning: true,
    round: 0,
    choices: [],
  }

  await t.test('accepts a participant choice', async () => {
    let updatedState
    client = {
      query: async (sql, params) => {
        if (sql.startsWith('SELECT')) {
          return {
            rows: [
              {
                participant_one_id: 'player1',
                participant_two_id: 'player2',
                game_state: baseState,
              },
            ],
          }
        }
        if (sql.startsWith('UPDATE')) updatedState = JSON.parse(params[1])
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.randomBattle.throwChoice('room-1', 'player1', 'rock', 0)

    assert.deepEqual(result.gameState.choices[0], { player1: 'rock' })
    assert.deepEqual(updatedState, result.gameState)
  })

  for (const scenario of [
    {
      name: 'rejects a nonparticipant',
      userId: 'player3',
      state: baseState,
      round: 0,
    },
    {
      name: 'rejects an inactive game',
      userId: 'player1',
      state: { ...baseState, gameRunning: false },
      round: 0,
    },
    {
      name: 'rejects a stale round',
      userId: 'player1',
      state: { ...baseState, round: 1 },
      round: 0,
    },
    {
      name: 'rejects a duplicate choice',
      userId: 'player1',
      state: { ...baseState, choices: [{ player1: 'rock' }] },
      round: 0,
    },
  ]) {
    await t.test(scenario.name, async () => {
      let updated = false
      client = {
        query: async (sql) => {
          if (sql.startsWith('SELECT')) {
            return {
              rows: [
                {
                  participant_one_id: 'player1',
                  participant_two_id: 'player2',
                  game_state: scenario.state,
                },
              ],
            }
          }
          if (sql.startsWith('UPDATE')) updated = true
          return { rows: [] }
        },
        release: () => {},
      }

      const result = await API.randomBattle.throwChoice(
        'room-1',
        scenario.userId,
        'paper',
        scenario.round
      )

      assert.equal(result, null)
      assert.equal(updated, false)
    })
  }
})

test('random battle resolves outcomes and ties correctly', async (t) => {
  const gameState = {
    player1: 100,
    player2: 80,
    gameRunning: true,
    round: 1,
    choices: [null, { player1: 'paper', player2: 'rock' }],
  }

  await t.test('updates health and advances the round after both choices', async () => {
    let updatedState
    client = {
      query: async (sql, params) => {
        if (sql.startsWith('SELECT')) {
          return {
            rows: [
              {
                participant_one_id: 'player1',
                participant_two_id: 'player2',
                game_state: gameState,
              },
            ],
          }
        }
        if (sql.startsWith('UPDATE')) updatedState = JSON.parse(params[1])
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.randomBattle.roundOutcome('room-1', 'player2', 50, 1, false)

    assert.equal(result.gameState.player2, 50)
    assert.equal(result.gameState.round, 2)
    assert.equal(result.gameState.gameRunning, true)
    assert.deepEqual(updatedState, result.gameState)
  })

  await t.test('stops the game when a player reaches zero health', async () => {
    client = {
      query: async (sql) => {
        if (sql.startsWith('SELECT')) {
          return {
            rows: [
              {
                participant_one_id: 'player1',
                participant_two_id: 'player2',
                game_state: gameState,
              },
            ],
          }
        }
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.randomBattle.roundOutcome('room-1', 'player2', 0, 1, true)

    assert.equal(result.gameState.player2, 0)
    assert.equal(result.gameState.round, 2)
    assert.equal(result.gameState.gameRunning, false)
  })

  await t.test('tie advances the round without changing health', async () => {
    const tieState = {
      ...gameState,
      choices: [null, { player1: 'rock', player2: 'rock' }],
    }
    client = {
      query: async (sql) => {
        if (sql.startsWith('SELECT')) return { rows: [{ game_state: tieState }] }
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.randomBattle.roundTie('room-1', 1)

    assert.equal(result.gameState.player1, 100)
    assert.equal(result.gameState.player2, 80)
    assert.equal(result.gameState.round, 2)
    assert.equal(result.gameState.gameRunning, true)
  })

  await t.test('rejects an outcome until both players have chosen', async () => {
    const incompleteState = {
      ...gameState,
      choices: [null, { player1: 'paper' }],
    }
    let updated = false
    client = {
      query: async (sql) => {
        if (sql.startsWith('SELECT')) {
          return {
            rows: [
              {
                participant_one_id: 'player1',
                participant_two_id: 'player2',
                game_state: incompleteState,
              },
            ],
          }
        }
        if (sql.startsWith('UPDATE')) updated = true
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.randomBattle.roundOutcome('room-1', 'player2', 50, 1, false)

    assert.equal(result, null)
    assert.equal(updated, false)
  })
})

test('random battle restart enforces participation and game-state rules', async (t) => {
  const completedState = {
    player1: 0,
    player2: 70,
    gameRunning: false,
    round: 3,
    choices: [],
  }

  const runRestart = async ({ userId = 'player1', state = completedState }) => {
    let updatedState
    client = {
      query: async (sql, params) => {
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
        if (sql.startsWith('UPDATE')) updatedState = JSON.parse(params[1])
        return { rows: [] }
      },
      release: () => {},
    }

    const result = await API.randomBattle.restart('room-1', userId)
    return { result, updatedState }
  }

  await t.test('restarts a completed game for a participant', async () => {
    const { result, updatedState } = await runRestart({})

    assert.equal(result.gameState.player1, 100)
    assert.equal(result.gameState.player2, 100)
    assert.equal(result.gameState.gameRunning, true)
    assert.equal(result.gameState.round, 0)
    assert.deepEqual(result.gameState.choices, [])
    assert.deepEqual(updatedState, result.gameState)
  })

  for (const scenario of [
    { name: 'rejects a nonparticipant', userId: 'player3' },
    { name: 'rejects a running game', state: { ...completedState, gameRunning: true } },
    { name: 'rejects a game that has not started', state: { ...completedState, round: 0 } },
    { name: 'rejects an abandoned game', state: { ...completedState, abandoned: true } },
  ]) {
    await t.test(scenario.name, async () => {
      const { result, updatedState } = await runRestart(scenario)
      assert.equal(result, null)
      assert.equal(updatedState, undefined)
    })
  }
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
