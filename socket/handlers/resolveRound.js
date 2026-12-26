const resolveRound = (roundChoices, weapons) => {
  if (!roundChoices || typeof roundChoices !== 'object') return null

  const userIds = Object.keys(roundChoices)
  if (userIds.length !== 2) return null

  const [user1, user2] = userIds
  const user1Choice = roundChoices[user1]
  const user2Choice = roundChoices[user2]
  const user1Weapon = weapons[user1Choice]
  const user2Weapon = weapons[user2Choice]

  if (!user1Weapon || !user2Weapon) return null

  const result = {
    user1,
    user2,
    user1Choice,
    user2Choice,
  }

  if (user1Weapon.beats.includes(user2Choice)) {
    return { ...result, winner: user1, loser: user2 }
  }

  if (user2Weapon.beats.includes(user1Choice)) {
    return { ...result, winner: user2, loser: user1 }
  }

  return { ...result, tie: true }
}

module.exports = resolveRound
