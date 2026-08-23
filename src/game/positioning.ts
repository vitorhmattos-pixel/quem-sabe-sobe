export type PositionResult = {
  playerId: string
  position: number
}

export type PlayerResult = {
  playerId: string
  position: number
  correct: boolean
}

/**
 * Calcula as novas posições de uma rodada em que
 * todos os jogadores respondem.
 *
 * Regra:
 * - jogadores que acertaram ficam à frente;
 * - jogadores que erraram ficam atrás;
 * - a ordem relativa dentro de cada grupo é preservada.
 *
 * Exemplo:
 *
 * A B C D
 * ✓ ✗ ✗ ✓
 *
 * resultado:
 *
 * A D B C
 */
export function calculatePositions(
  players: PlayerResult[],
): PositionResult[] {
  const correctPlayers = players
    .filter((player) => player.correct)
    .sort((a, b) => a.position - b.position)

  const incorrectPlayers = players
    .filter((player) => !player.correct)
    .sort((a, b) => a.position - b.position)

  const orderedPlayers = [
    ...correctPlayers,
    ...incorrectPlayers,
  ]

  return orderedPlayers.map((player, index) => ({
    playerId: player.playerId,
    position: index + 1,
  }))
}

export function calculateSinglePlayerPosition(
  players: PositionResult[],
  playerId: string,
  correct: boolean,
): PositionResult[] {
  const orderedPlayers = [...players].sort(
    (a, b) => a.position - b.position,
  )

  const currentIndex = orderedPlayers.findIndex(
    (player) => player.playerId === playerId,
  )

  if (currentIndex === -1) {
    return orderedPlayers
  }

  const targetIndex = correct
    ? Math.max(0, currentIndex - 1)
    : Math.min(orderedPlayers.length - 1, currentIndex + 1)

  if (targetIndex === currentIndex) {
    return orderedPlayers
  }

  const [player] = orderedPlayers.splice(currentIndex, 1)

  orderedPlayers.splice(targetIndex, 0, player)

  return orderedPlayers.map((player, index) => ({
    playerId: player.playerId,
    position: index + 1,
  }))
}