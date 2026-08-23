import { applyRoundScore } from './player'
import type { Player } from './player'
import { calculatePositions } from './positioning'
import { calculateRoundScores } from './scoring'

export interface RoundAnswer {
    playerId: string
    correct: boolean
}

export function processRound(
    players: Player[],
    answers: RoundAnswer[],
): Player[] {
    const playerResults = players.map((player) => {
        const answer = answers.find(
            (answer) => answer.playerId === player.id,
        )

        return {
            playerId: player.id,
            position: player.position,
            correct: answer?.correct ?? false,
        }
    })

    const positions = calculatePositions(playerResults)

    const scores = calculateRoundScores(
        positions,
        'normal',
    )

    const updatedPlayers = players.map((player) => {
        const newPosition = positions.find(
            (position) => position.playerId === player.id,
        )

        const roundScore = scores.find(
            (score) => score.playerId === player.id,
        )

        const updatedPlayer = applyRoundScore(
            player,
            roundScore?.points ?? 0,
        )

        return {
            ...updatedPlayer,
            position: newPosition?.position ?? player.position,
        }
    })

    return updatedPlayers.sort(
        (a, b) => a.position - b.position,
    )
}