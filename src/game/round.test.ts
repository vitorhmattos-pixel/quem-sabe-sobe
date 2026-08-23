import { describe, expect, it } from 'vitest'
import { isRoundFinished } from './round'

describe('isRoundFinished', () => {
  describe('múltipla escolha', () => {
    it('não encerra enquanto houver perguntas', () => {
      expect(
        isRoundFinished({
          type: 'multiple_choice',
          totalItems: 5,
          currentItem: 4,
          processedItems: 4,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(false)
    })

    it('encerra quando todas as perguntas foram feitas e processadas', () => {
      expect(
        isRoundFinished({
          type: 'multiple_choice',
          totalItems: 5,
          currentItem: 5,
          processedItems: 5,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(true)
    })

    it('não encerra se a última pergunta foi apresentada mas ainda não processada', () => {
      expect(
        isRoundFinished({
          type: 'multiple_choice',
          totalItems: 5,
          currentItem: 5,
          processedItems: 4,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(false)
    })
  })

  describe('anagrama', () => {
    it('encerra quando todas as palavras foram apresentadas e processadas', () => {
      expect(
        isRoundFinished({
          type: 'anagram',
          totalItems: 3,
          currentItem: 3,
          processedItems: 3,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(true)
    })

    it('não encerra enquanto houver palavras pendentes', () => {
      expect(
        isRoundFinished({
          type: 'anagram',
          totalItems: 3,
          currentItem: 2,
          processedItems: 2,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(false)
    })
  })

  describe('imagem', () => {
    it('encerra quando todas as imagens foram apresentadas e processadas', () => {
      expect(
        isRoundFinished({
          type: 'image',
          totalItems: 4,
          currentItem: 4,
          processedItems: 4,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(true)
    })

    it('não encerra se a última imagem ainda não teve a posição reorganizada', () => {
      expect(
        isRoundFinished({
          type: 'image',
          totalItems: 4,
          currentItem: 4,
          processedItems: 3,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(false)
    })
  })

  describe('aquecimento', () => {
    it('não encerra enquanto algum jogador não tiver posição', () => {
      expect(
        isRoundFinished({
          type: 'warming_up',
          totalItems: 0,
          currentItem: 0,
          processedItems: 0,
          allPlayersPositioned: false,
          resultsPresented: false,
        }),
      ).toBe(false)
    })

    it('encerra quando todos os jogadores tiverem posição', () => {
      expect(
        isRoundFinished({
          type: 'warming_up',
          totalItems: 0,
          currentItem: 0,
          processedItems: 0,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(true)
    })
  })

  describe('rodada final', () => {
    it('não encerra antes dos resultados serem apresentados', () => {
      expect(
        isRoundFinished({
          type: 'final',
          totalItems: 0,
          currentItem: 0,
          processedItems: 0,
          allPlayersPositioned: true,
          resultsPresented: false,
        }),
      ).toBe(false)
    })

    it('encerra quando os resultados forem apresentados', () => {
      expect(
        isRoundFinished({
          type: 'final',
          totalItems: 0,
          currentItem: 0,
          processedItems: 0,
          allPlayersPositioned: true,
          resultsPresented: true,
        }),
      ).toBe(true)
    })
  })
})