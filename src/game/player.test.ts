import { describe, expect, it } from 'vitest'
import {
    createPlayer,
    movePlayer,
    addScore,
    applyRoundScore,
} from './player'

describe('player', () => {
    it('cria um jogador com posição e pontuação iniciais', () => {
        const player = createPlayer('A', 'João')

        expect(player.id).toBe('A')
        expect(player.name).toBe('João')
        expect(player.position).toBe(0)
        expect(player.score).toBe(0)
    })

    it('permite criar um jogador em uma posição específica', () => {
        const player = createPlayer('A', 'João', 5)

        expect(player.position).toBe(5)
        expect(player.score).toBe(0)
    })

    it('move o jogador para uma nova posição', () => {
        const player = createPlayer('A', 'João', 2)

        const result = movePlayer(player, 7)

        expect(result.position).toBe(7)
        expect(result.id).toBe('A')
        expect(result.name).toBe('João')
        expect(result.score).toBe(0)
    })

    it('não permite posição negativa', () => {
        const player = createPlayer('A', 'João')

        expect(() => movePlayer(player, -1)).toThrow()
    })

    it('adiciona pontos ao jogador', () => {
        const player = createPlayer('A', 'João')

        const result = addScore(player, 100)

        expect(result.score).toBe(100)
    })

    it('acumula pontos', () => {
        const player = createPlayer('A', 'João')

        const first = addScore(player, 100)
        const second = addScore(first, 50)

        expect(second.score).toBe(150)
    })

    it('não permite adicionar pontuação negativa', () => {
        const player = createPlayer('A', 'João')

        expect(() => addScore(player, -10)).toThrow()
    })

    it('não altera o jogador original ao mover', () => {
        const player = createPlayer('A', 'João', 2)

        const result = movePlayer(player, 8)

        expect(player.position).toBe(2)
        expect(result.position).toBe(8)
    })

    it('não altera o jogador original ao adicionar pontos', () => {
        const player = createPlayer('A', 'João')

        const result = addScore(player, 100)

        expect(player.score).toBe(0)
        expect(result.score).toBe(100)
    })

    it('aplica a pontuação de uma rodada', () => {
        const player = createPlayer('A', 'João')

        const result = applyRoundScore(player, 30)

        expect(result.score).toBe(30)
    })

    it('acumula a pontuação de diferentes rodadas', () => {
        const player = createPlayer('A', 'João')

        const firstRound = applyRoundScore(player, 30)
        const secondRound = applyRoundScore(firstRound, 20)

        expect(secondRound.score).toBe(50)
    })

    it('não altera o jogador original ao aplicar pontuação', () => {
        const player = createPlayer('A', 'João')

        const result = applyRoundScore(player, 30)

        expect(player.score).toBe(0)
        expect(result.score).toBe(30)
    })

    it('não permite pontuação negativa na rodada', () => {
        const player = createPlayer('A', 'João')

        expect(() => applyRoundScore(player, -10)).toThrow()
    })
})