import { describe, expect, it } from 'vitest'
import { calculateRoundScores } from './scoring'

describe('calculateRoundScores', () => {
  it('não dá pontos no aquecimento', () => {
    const result = calculateRoundScores(
      [
        { playerId: 'A', position: 1 },
        { playerId: 'B', position: 2 },
        { playerId: 'C', position: 3 },
      ],
      'warming_up',
    )

    expect(result).toEqual([
      { playerId: 'A', points: 0 },
      { playerId: 'B', points: 0 },
      { playerId: 'C', points: 0 },
    ])
  })

  it('distribui pontos normalmente pela posição', () => {
    const result = calculateRoundScores(
      [
        { playerId: 'A', position: 1 },
        { playerId: 'B', position: 2 },
        { playerId: 'C', position: 3 },
        { playerId: 'D', position: 4 },
        { playerId: 'E', position: 5 },
      ],
      'normal',
    )

    expect(result).toEqual([
      { playerId: 'A', points: 50 },
      { playerId: 'B', points: 40 },
      { playerId: 'C', points: 30 },
      { playerId: 'D', points: 20 },
      { playerId: 'E', points: 10 },
    ])
  })

  it('na última rodada somente o primeiro recebe pontos', () => {
    const result = calculateRoundScores(
      [
        { playerId: 'A', position: 1 },
        { playerId: 'B', position: 2 },
        { playerId: 'C', position: 3 },
        { playerId: 'D', position: 4 },
        { playerId: 'E', position: 5 },
      ],
      'final',
    )

    expect(result).toEqual([
      { playerId: 'A', points: 50 },
      { playerId: 'B', points: 0 },
      { playerId: 'C', points: 0 },
      { playerId: 'D', points: 0 },
      { playerId: 'E', points: 0 },
    ])
  })

  it('na última rodada cada jogador empatado em primeiro recebe a premiação completa', () => {
    const result = calculateRoundScores(
      [
        { playerId: 'A', position: 1 },
        { playerId: 'B', position: 1 },
        { playerId: 'C', position: 3 },
        { playerId: 'D', position: 4 },
      ],
      'final',
    )

    expect(result).toEqual([
      { playerId: 'A', points: 40 },
      { playerId: 'B', points: 40 },
      { playerId: 'C', points: 0 },
      { playerId: 'D', points: 0 },
    ])
  })
})