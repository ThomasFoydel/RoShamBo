const test = require('node:test')
const assert = require('node:assert/strict')
const resolveRound = require('../socket/handlers/resolveRound')

const weapons = {
  rock: { beats: ['scissors', 'bird'] },
  paper: { beats: ['tree', 'rock'] },
  scissors: { beats: ['bird', 'paper'] },
  bird: { beats: ['paper', 'tree'] },
  tree: { beats: ['rock', 'scissors'] },
}

test('resolves a winning choice for the first player', () => {
  assert.deepEqual(resolveRound({ 'user-1': 'rock', 'user-2': 'scissors' }, weapons), {
    user1: 'user-1',
    user2: 'user-2',
    user1Choice: 'rock',
    user2Choice: 'scissors',
    winner: 'user-1',
    loser: 'user-2',
  })
})

test('resolves a winning choice for the second player', () => {
  const result = resolveRound({ 'user-1': 'rock', 'user-2': 'paper' }, weapons)
  assert.equal(result.winner, 'user-2')
  assert.equal(result.loser, 'user-1')
})

test('identifies a tie', () => {
  const result = resolveRound({ 'user-1': 'rock', 'user-2': 'rock' }, weapons)
  assert.equal(result.tie, true)
  assert.equal(result.user1Choice, 'rock')
})

test('rejects incomplete, invalid, or malformed round choices', () => {
  assert.equal(resolveRound(null, weapons), null)
  assert.equal(resolveRound({ 'user-1': 'rock' }, weapons), null)
  assert.equal(resolveRound({ 'user-1': 'laser', 'user-2': 'rock' }, weapons), null)
  assert.equal(
    resolveRound({ 'user-1': 'rock', 'user-2': 'scissors', 'user-3': 'paper' }, weapons),
    null
  )
})
