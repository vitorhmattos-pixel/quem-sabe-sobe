import { describe, expect, it } from 'vitest'
import {
    createGame,
    startWarmup,
    finishWarmup,
    nextQuestion,
    nextAnagramWord,
    nextImage,
    showFinalResults,
    finishGame,
} from './gameState'
import { createPlayer } from './player'
import { processCurrentRound } from './gameFlow'
import { multipleChoiceQuestions, anagramQuestions, imageQuestions } from './questions'

describe('fluxo completo da partida', () => {
    it('percorre todas as fases na ordem correta', () => {
        const game = createGame([
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ])

        expect(game.phase).toBe('setup')

        const warmup = startWarmup(game)
        expect(warmup.phase).toBe('warmup')

        const multipleChoice = finishWarmup(warmup)
        expect(multipleChoice.phase).toBe('multiple-choice')

        const anagram = nextQuestion(multipleChoice, 1)
        expect(anagram.phase).toBe('anagram')

        const image = nextAnagramWord(anagram, 1)
        expect(image.phase).toBe('image')

        const final = nextImage(image, 1)
        expect(final.phase).toBe('final')

        const results = showFinalResults(final)
        expect(results.phase).toBe('results')

        const finished = finishGame(results)
        expect(finished.phase).toBe('finished')
    })

    it('preserva os jogadores durante todo o fluxo', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        const game = createGame(players)
        const warmup = startWarmup(game)
        const multipleChoice = finishWarmup(warmup)
        const anagram = nextQuestion(multipleChoice, 1)
        const image = nextAnagramWord(anagram, 1)
        const final = nextImage(image, 1)
        const results = showFinalResults(final)
        const finished = finishGame(results)

        expect(finished.players).toEqual(players)
    })

    it('não permite pular fases da partida', () => {
        const game = createGame([
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ])

        expect(() => nextQuestion(game, 1)).toThrow()
        expect(() => nextAnagramWord(game, 1)).toThrow()
        expect(() => nextImage(game, 1)).toThrow()
        expect(() => showFinalResults(game)).toThrow()
        expect(() => finishGame(game)).toThrow()
    })
})

describe('processCurrentRound', () => {
    it('processa uma pergunta de múltipla escolha e atualiza os jogadores', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        const question = multipleChoiceQuestions[0]

        const result = processCurrentRound(
            game,
            question,
            [
                {
                    playerId: 'A',
                    answer: question.correctAnswer,
                },
                {
                    playerId: 'B',
                    answer: 'A',
                },
            ],
        )

        expect(result.players.find((player) => player.id === 'A')?.score).toBe(20)
        expect(result.players.find((player) => player.id === 'B')?.score).toBe(10)
    })

    it('avança para a próxima pergunta de múltipla escolha', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        const question = multipleChoiceQuestions[0]

        const result = processCurrentRound(
            game,
            question,
            [
                {
                    playerId: 'A',
                    answer: question.correctAnswer,
                },
            ],
        )

        expect(result.phase).toBe('multiple-choice')
        expect(result.currentQuestion).toBe(1)
    })

    it('processa anagrama usando a confirmação do host', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        game = {
            ...game,
            currentQuestion: multipleChoiceQuestions.length - 1,
        }

        game = nextQuestion(
            game,
            multipleChoiceQuestions.length,
        )

        const question = anagramQuestions[0]

        const result = processCurrentRound(
            game,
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

        expect(result.phase).toBe('anagram')
        expect(result.currentQuestion).toBe(1)

        expect(result.players.find((player) => player.id === 'A')?.score).toBe(20)
        expect(result.players.find((player) => player.id === 'B')?.score).toBe(10)
    })

    it('processa imagem usando a confirmação do host', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        game = {
            ...game,
            currentQuestion: multipleChoiceQuestions.length - 1,
        }

        game = nextQuestion(
            game,
            multipleChoiceQuestions.length,
        )

        game = {
            ...game,
            currentQuestion: anagramQuestions.length - 1,
        }

        game = nextAnagramWord(
            game,
            anagramQuestions.length,
        )

        const question = imageQuestions[0]

        const result = processCurrentRound(
            game,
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

        expect(result.phase).toBe('image')
        expect(result.currentQuestion).toBe(1)

        expect(result.players.find((player) => player.id === 'A')?.score).toBe(20)
        expect(result.players.find((player) => player.id === 'B')?.score).toBe(10)
    })

    it('vai para anagrama ao terminar todas as perguntas de múltipla escolha', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        const question = multipleChoiceQuestions[
            multipleChoiceQuestions.length - 1
        ]

        game = {
            ...game,
            currentQuestion: multipleChoiceQuestions.length - 1,
        }

        const result = processCurrentRound(
            game,
            question,
            [
                {
                    playerId: 'A',
                    answer: question.correctAnswer,
                },
            ],
        )

        expect(result.phase).toBe('anagram')
        expect(result.currentQuestion).toBe(0)
    })

    it('vai para imagem ao terminar todos os anagramas', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        // Coloca a partida no anagrama
        game = {
            ...game,
            phase: 'anagram',
            currentQuestion: anagramQuestions.length - 1,
        }

        const question = anagramQuestions[anagramQuestions.length - 1]

        const result = processCurrentRound(
            game,
            question,
            [
                {
                    playerId: 'A',
                    correct: true,
                },
            ],
        )

        expect(result.phase).toBe('image')
        expect(result.currentQuestion).toBe(0)
    })

    it('vai para a rodada final ao terminar todas as imagens', () => {
        const players = [
            createPlayer('A', 'Jogador A', 1),
            createPlayer('B', 'Jogador B', 2),
        ]

        let game = createGame(players)
        game = startMultipleChoiceForTest(game)

        // Coloca a partida diretamente no último item da fase de imagem.
        game = {
            ...game,
            phase: 'image',
            currentQuestion: imageQuestions.length - 1,
        }

        const question = imageQuestions[imageQuestions.length - 1]

        const result = processCurrentRound(
            game,
            question,
            [
                {
                    playerId: 'A',
                    correct: true,
                },
            ],
        )

        expect(result.phase).toBe('final')
        expect(result.currentQuestion).toBe(0)
    })
})

function startMultipleChoiceForTest(game: ReturnType<typeof createGame>) {
    return {
        ...game,
        phase: 'multiple-choice' as const,
        currentQuestion: 0,
    }
}