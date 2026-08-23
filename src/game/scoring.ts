export type RoundType = 'warming_up' | 'normal' | 'final'

export interface PlayerScore {
  playerId: string
  points: number
}

export function calculateRoundScores(
  players: { playerId: string; position: number }[],
  roundType: RoundType,
): PlayerScore[] {
  if (roundType === 'warming_up') {
    return players.map((player) => ({
      playerId: player.playerId,
      points: 0,
    }))
  }

  const playerCount = players.length

  if (roundType === 'final') {
    return players.map((player) => ({
      playerId: player.playerId,
      points: player.position === 1 ? playerCount * 10 : 0,
    }))
  }

  return players.map((player) => ({
    playerId: player.playerId,
    points: (playerCount - player.position + 1) * 10,
  }))
}