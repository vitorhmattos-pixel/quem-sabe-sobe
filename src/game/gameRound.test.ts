import { describe, expect, it } from 'vitest'
import { processGameRound } from './gameRound'
import { multipleChoiceQuestions, anagramQuestions } from './questions'
import type { Player } from './player'

describe('processGameRound', () => {
    it('processa uma rodada completa de múltipla escolha', () => {
        const players: Player[] = [
            {
                id: 'A',
                name: 'Jogador A',
                position: 1,
                score: 0,
            },
            {
                id: 'B',
                name: 'Jogador B',
                position: 2,
                score: 0,
            },
            {
                id: 'C',
                name: 'Jogador C',
                position: 3,
                score: 0,
            },
        ]

        const question = multipleChoiceQuestions[0]

        const result = processGameRound(
            players,
            question,
            [
                { playerId: 'A', answer: 'B' },
                { playerId: 'B', answer: 'A' },
                { playerId: 'C', answer: 'B' },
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

    it('processa uma rodada completa de anagrama', () => {
        const players: Player[] = [
            {
                id: 'A',
                name: 'Jogador A',
                position: 1,
                score: 0,
            },
            {
                id: 'B',
                name: 'Jogador B',
                position: 2,
                score: 0,
            },
        ]

        const question = anagramQuestions[0]

        const result = processGameRound(
            players,
            question,
            [
                {
                    playerId: 'A',
                    correct: true,
                },
                {
                    playerId: 'B',
                    correct: false,
                },
            ],
        )

        expect(result.find((player) => player.id === 'A')).toEqual({
            id: 'A',
            name: 'Jogador A',
            position: 1,
            score: 20,
        })

        expect(result.find((player) => player.id === 'B')).toEqual({
            id: 'B',
            name: 'Jogador B',
            position: 2,
            score: 10,
        })
    })

    it('considera jogadores sem resposta como incorretos', () => {
        const players: Player[] = [
            {
                id: 'A',
                name: 'Jogador A',
                position: 1,
                score: 0,
            },
            {
                id: 'B',
                name: 'Jogador B',
                position: 2,
                score: 0,
            },
        ]

        const question = multipleChoiceQuestions[0]

        const result = processGameRound(
            players,
            question,
            [
                {
                    playerId: 'A',
                    answer: question.correctAnswer,
                },
            ],
        )

        expect(result.find((player) => player.id === 'A')?.position).toBe(
            1,
        )

        expect(result.find((player) => player.id === 'B')?.position).toBe(
            2,
        )

        expect(result.find((player) => player.id === 'A')?.score).toBe(
            20,
        )

        expect(result.find((player) => player.id === 'B')?.score).toBe(
            10,
        )
    })
})
