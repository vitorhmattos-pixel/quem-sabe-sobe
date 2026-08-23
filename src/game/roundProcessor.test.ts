import { describe, expect, it } from 'vitest'
import { createPlayer } from './player'
import { processRound } from './roundProcessor'

describe('processRound', () => {
    it('atualiza posições e pontuação com base nas respostas', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
            createPlayer('C', 'Jogador C', 3),
        ]

        const result = processRound(
            players,
            [
                { playerId: 'A', correct: true },
                { playerId: 'B', correct: false },
                { playerId: 'C', correct: true },
            ],
        )

        expect(result).toEqual([
            {
                id: 'A',
                name: 'Jogador A',
                position: 1,
                score: 30,
            },
            {
                id: 'C',
                name: 'Jogador C',
                position: 2,
                score: 20,
            },
            {
                id: 'B',
                name: 'Jogador B',
                position: 3,
                score: 10,
            },
        ])
    })

    it('acumula a pontuação das rodadas', () => {
        const players = [
            {
                ...createPlayer('A', 'Jogador A', 1),
                score: 0,
            },
            {
                ...createPlayer('B', 'Jogador B', 2),
                score: 10,
            },
        ]

        const firstRound = processRound(
            players,
            [
                { playerId: 'A', correct: true },
                { playerId: 'B', correct: false },
            ],
        )

        const result = processRound(
            firstRound,
            [
                { playerId: 'A', correct: false },
                { playerId: 'B', correct: true },
            ],
        )

        expect(
            result.find((player) => player.id === 'A')?.score,
        ).toBe(30)

        expect(
            result.find((player) => player.id === 'B')?.score,
        ).toBe(40)
    })

    it('não altera os jogadores originais', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        const originalPlayers = structuredClone(players)

        processRound(
            players,
            [
                { playerId: 'A', correct: true },
                { playerId: 'B', correct: false },
            ],
        )

        expect(players).toEqual(originalPlayers)
    })
})