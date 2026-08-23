import { describe, expect, it } from 'vitest'
import {
    calculatePositions,
    calculateSinglePlayerPosition,
} from './positioning'

describe('calculatePositions', () => {
    it('mantém todos na mesma posição quando todos acertam', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: true },
            { playerId: 'B', position: 2, correct: true },
            { playerId: 'C', position: 3, correct: true },
            { playerId: 'D', position: 4, correct: true },
        ])

        expect(result).toEqual([
            { playerId: 'A', position: 1 },
            { playerId: 'B', position: 2 },
            { playerId: 'C', position: 3 },
            { playerId: 'D', position: 4 },
        ])
    })

    it('mantém todos na mesma posição quando todos erram', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: false },
            { playerId: 'B', position: 2, correct: false },
            { playerId: 'C', position: 3, correct: false },
            { playerId: 'D', position: 4, correct: false },
        ])

        expect(result).toEqual([
            { playerId: 'A', position: 1 },
            { playerId: 'B', position: 2 },
            { playerId: 'C', position: 3 },
            { playerId: 'D', position: 4 },
        ])
    })

    it('primeiro acerta e segundo erra: trocam de posição', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: false },
            { playerId: 'B', position: 2, correct: true },
        ])

        expect(result).toEqual([
            { playerId: 'B', position: 1 },
            { playerId: 'A', position: 2 },
        ])
    })

    it('aplica o exemplo A D B C', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: true },
            { playerId: 'B', position: 2, correct: false },
            { playerId: 'C', position: 3, correct: false },
            { playerId: 'D', position: 4, correct: true },
        ])

        expect(result).toEqual([
            { playerId: 'A', position: 1 },
            { playerId: 'D', position: 2 },
            { playerId: 'B', position: 3 },
            { playerId: 'C', position: 4 },
        ])
    })

    it('último acerta e todos os demais erram', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: false },
            { playerId: 'B', position: 2, correct: false },
            { playerId: 'C', position: 3, correct: false },
            { playerId: 'D', position: 4, correct: true },
        ])

        expect(result).toEqual([
            { playerId: 'D', position: 1 },
            { playerId: 'A', position: 2 },
            { playerId: 'B', position: 3 },
            { playerId: 'C', position: 4 },
        ])
    })

    it('com 5 jogadores: acertos e erros alternados', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: false },
            { playerId: 'B', position: 2, correct: true },
            { playerId: 'C', position: 3, correct: false },
            { playerId: 'D', position: 4, correct: true },
            { playerId: 'E', position: 5, correct: false },
        ])

        expect(result).toEqual([
            { playerId: 'B', position: 1 },
            { playerId: 'D', position: 2 },
            { playerId: 'A', position: 3 },
            { playerId: 'C', position: 4 },
            { playerId: 'E', position: 5 },
        ])
    })

    it('com 6 jogadores: somente o último acerta', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: false },
            { playerId: 'B', position: 2, correct: false },
            { playerId: 'C', position: 3, correct: false },
            { playerId: 'D', position: 4, correct: false },
            { playerId: 'E', position: 5, correct: false },
            { playerId: 'F', position: 6, correct: true },
        ])

        expect(result).toEqual([
            { playerId: 'F', position: 1 },
            { playerId: 'A', position: 2 },
            { playerId: 'B', position: 3 },
            { playerId: 'C', position: 4 },
            { playerId: 'D', position: 5 },
            { playerId: 'E', position: 6 },
        ])
    })

    it('com 6 jogadores: somente o primeiro acerta', () => {
        const result = calculatePositions([
            { playerId: 'A', position: 1, correct: true },
            { playerId: 'B', position: 2, correct: false },
            { playerId: 'C', position: 3, correct: false },
            { playerId: 'D', position: 4, correct: false },
            { playerId: 'E', position: 5, correct: false },
            { playerId: 'F', position: 6, correct: false },
        ])

        expect(result).toEqual([
            { playerId: 'A', position: 1 },
            { playerId: 'B', position: 2 },
            { playerId: 'C', position: 3 },
            { playerId: 'D', position: 4 },
            { playerId: 'E', position: 5 },
            { playerId: 'F', position: 6 },
        ])
    })

    describe('calculateSinglePlayerPosition', () => {
        it('jogador do meio acerta e sobe uma posição', () => {
            const result = calculateSinglePlayerPosition(
                [
                    { playerId: 'A', position: 1 },
                    { playerId: 'B', position: 2 },
                    { playerId: 'C', position: 3 },
                    { playerId: 'D', position: 4 },
                ],
                'C',
                true,
            )

            expect(result).toEqual([
                { playerId: 'A', position: 1 },
                { playerId: 'C', position: 2 },
                { playerId: 'B', position: 3 },
                { playerId: 'D', position: 4 },
            ])
        })

        it('jogador do meio erra e desce uma posição', () => {
            const result = calculateSinglePlayerPosition(
                [
                    { playerId: 'A', position: 1 },
                    { playerId: 'B', position: 2 },
                    { playerId: 'C', position: 3 },
                    { playerId: 'D', position: 4 },
                ],
                'B',
                false,
            )

            expect(result).toEqual([
                { playerId: 'A', position: 1 },
                { playerId: 'C', position: 2 },
                { playerId: 'B', position: 3 },
                { playerId: 'D', position: 4 },
            ])
        })

        it('primeiro colocado acerta e permanece em primeiro', () => {
            const result = calculateSinglePlayerPosition(
                [
                    { playerId: 'A', position: 1 },
                    { playerId: 'B', position: 2 },
                    { playerId: 'C', position: 3 },
                ],
                'A',
                true,
            )

            expect(result).toEqual([
                { playerId: 'A', position: 1 },
                { playerId: 'B', position: 2 },
                { playerId: 'C', position: 3 },
            ])
        })

        it('último colocado erra e permanece em último', () => {
            const result = calculateSinglePlayerPosition(
                [
                    { playerId: 'A', position: 1 },
                    { playerId: 'B', position: 2 },
                    { playerId: 'C', position: 3 },
                ],
                'C',
                false,
            )

            expect(result).toEqual([
                { playerId: 'A', position: 1 },
                { playerId: 'B', position: 2 },
                { playerId: 'C', position: 3 },
            ])
        })        
    })
})