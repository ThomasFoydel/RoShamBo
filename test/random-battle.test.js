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
