import { describe, expect, it } from 'vitest'
import { createPlayer } from './player'

import {
    createGame,
    startWarmup,
    finishWarmup,
    startMultipleChoice,
    nextQuestion,
    startAnagram,
    nextAnagramWord,
    startImage,
    nextImage,
    showFinalResults,
    finishGame,
} from './gameState'

describe('gameState', () => {
    it('cria a partida no setup', () => {
        const game = createGame([
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ])

        expect(game.phase).toBe('setup')
        expect(game.currentQuestion).toBe(0)
    })

    it('inicia o aquecimento', () => {
        const game = createGame([
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ])

        const result = startWarmup(game)

        expect(result.phase).toBe('warmup')
    })

    it('termina o aquecimento quando todos os jogadores possuem posição', () => {
        const game = startWarmup(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        const result = finishWarmup(game)

        expect(result.phase).toBe('multiple-choice')
        expect(result.currentQuestion).toBe(0)
    })

    it('inicia múltipla escolha', () => {
        const game = createGame([
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ])

        const result = startMultipleChoice(game)

        expect(result.phase).toBe('multiple-choice')
        expect(result.currentQuestion).toBe(0)
    })

    it('avança para a próxima pergunta', () => {
        const game = startMultipleChoice(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        const result = nextQuestion(game, 3)

        expect(result.currentQuestion).toBe(1)
        expect(result.phase).toBe('multiple-choice')
    })

    it('termina múltipla escolha após todas as perguntas', () => {
        const game = startMultipleChoice(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        const result = nextQuestion(game, 1)

        expect(result.phase).toBe('anagram')
        expect(result.currentQuestion).toBe(0)
    })

    it('avança entre palavras do anagrama', () => {
        const game = gameAtAnagram()

        const result = nextAnagramWord(game, 3)

        expect(result.currentQuestion).toBe(1)
        expect(result.phase).toBe('anagram')
    })

    it('termina anagrama após todas as palavras', () => {
        const game = gameAtAnagram()

        const result = nextAnagramWord(game, 1)

        expect(result.phase).toBe('image')
        expect(result.currentQuestion).toBe(0)
    })

    it('termina imagem após todas as imagens', () => {
        const game = gameAtImage()

        const result = nextImage(game, 1)

        expect(result.phase).toBe('final')
        expect(result.currentQuestion).toBe(0)
    })

    it('apresenta os resultados da rodada final', () => {
        const game = gameAtFinal()

        const result = showFinalResults(game)

        expect(result.phase).toBe('results')
    })

    it('finaliza a partida depois de apresentar os resultados', () => {
        const game = gameAtResults()

        const result = finishGame(game)

        expect(result.phase).toBe('finished')
    })

    it('não permite finalizar o aquecimento antes de todos terem posição', () => {
        const game = startWarmup(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 0),
            ])
        )

        expect(() => finishWarmup(game)).toThrow()
    })

    it('não permite avançar pergunta fora da múltipla escolha', () => {
        const game = startWarmup(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        expect(() => nextQuestion(game, 5)).toThrow()
    })

    it('não permite iniciar anagrama antes da múltipla escolha', () => {
        const game = startWarmup(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        expect(() => startAnagram(game)).toThrow()
    })

    it('não permite avançar anagrama fora da fase de anagrama', () => {
        const game = startMultipleChoice(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        expect(() => nextAnagramWord(game, 5)).toThrow()
    })

    it('não permite iniciar imagem antes do anagrama', () => {
        const game = startMultipleChoice(
            createGame([
                createPlayer('A', 'Jogador A', 1),
                createPlayer('B', 'Jogador B', 2),
            ])
        )

        expect(() => startImage(game)).toThrow()
    })

    it('não permite avançar imagem fora da fase de imagem', () => {
        const game = gameAtAnagram()

        expect(() => nextImage(game, 5)).toThrow()
    })

    it('não permite apresentar resultados antes da rodada final', () => {
        let game = createGame([
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ])

        game = startMultipleChoice(game)
        game = nextQuestion(game, 1)

        // Agora estamos em anagram
        game = nextAnagramWord(game, 1)

        // Agora estamos em image
        expect(game.phase).toBe('image')

        expect(() => showFinalResults(game)).toThrow()
    })

    it('não permite finalizar o jogo antes dos resultados', () => {
        const game = gameAtFinal()

        expect(() => finishGame(game)).toThrow()
    })
})

function createPlayers() {
    return [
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
}

function gameAtMultipleChoice() {
    return startMultipleChoice(createGame(createPlayers()))
}

function gameAtAnagram() {
    const game = gameAtMultipleChoice()
    return nextQuestion(game, 1)
}

function gameAtImage() {
    const game = gameAtAnagram()
    return nextAnagramWord(game, 1)
}

function gameAtFinal() {
    const game = gameAtImage()
    return nextImage(game, 1)
}

function gameAtResults() {
    const game = gameAtFinal()
    return showFinalResults(game)
}