import type { Player } from './player'

export type GamePhase =
    | 'setup'
    | 'warmup'
    | 'multiple-choice'
    | 'anagram'
    | 'image'
    | 'final'
    | 'results'
    | 'finished'

export interface GameState {
    phase: GamePhase
    players: Player[]
    currentQuestion: number
    answers: GameAnswer[]
}

export interface GameAnswer {
    playerId: string
    correct: boolean
}

export function createGame(players: Player[]): GameState {
    return {
        phase: 'setup',
        players: [...players],
        currentQuestion: 0,
        answers: [],
    }
}

export function startWarmup(game: GameState): GameState {
    return {
        ...game,
        phase: 'warmup',
        currentQuestion: 0,
    }
}

export function finishWarmup(game: GameState): GameState {
    if (game.phase !== 'warmup') {
        throw new Error('O aquecimento não está em andamento')
    }

    const allPlayersHavePosition = game.players.every(
        (player) => player.position > 0,
    )

    if (!allPlayersHavePosition) {
        throw new Error('Todos os jogadores precisam ter uma posição')
    }

    return {
        ...game,
        phase: 'multiple-choice',
        currentQuestion: 0,
    }
}

export function startMultipleChoice(game: GameState): GameState {
    if (game.phase !== 'setup' && game.phase !== 'warmup') {
        throw new Error('Não é possível iniciar a múltipla escolha nesta fase')
    }

    return {
        ...game,
        phase: 'multiple-choice',
        currentQuestion: 0,
        answers: [],
    }
}

export function nextQuestion(
    game: GameState,
    totalQuestions: number,
): GameState {
    if (game.phase !== 'multiple-choice') {
        throw new Error('Não estamos na fase de múltipla escolha')
    }

    const nextQuestionIndex = game.currentQuestion + 1

    if (nextQuestionIndex >= totalQuestions) {
        return {
            ...game,
            phase: 'anagram',
            currentQuestion: 0,
        }
    }

    return {
        ...game,
        currentQuestion: nextQuestionIndex,
    }
}

export function startAnagram(game: GameState): GameState {
    if (game.phase !== 'multiple-choice') {
        throw new Error('Não é possível iniciar o anagrama nesta fase')
    }

    return {
        ...game,
        phase: 'anagram',
        currentQuestion: 0,
    }
}

export function nextAnagramWord(
    game: GameState,
    totalWords: number,
): GameState {
    if (game.phase !== 'anagram') {
        throw new Error('Não estamos na fase de anagrama')
    }

    const nextWordIndex = game.currentQuestion + 1

    if (nextWordIndex >= totalWords) {
        return {
            ...game,
            phase: 'image',
            currentQuestion: 0,
        }
    }

    return {
        ...game,
        currentQuestion: nextWordIndex,
    }
}

export function startImage(game: GameState): GameState {
    if (game.phase !== 'anagram') {
        throw new Error('Não é possível iniciar a fase de imagem nesta fase')
    }

    return {
        ...game,
        phase: 'image',
        currentQuestion: 0,
    }
}

export function nextImage(
    game: GameState,
    totalImages: number,
): GameState {
    if (game.phase !== 'image') {
        throw new Error('Não estamos na fase de imagem')
    }

    const nextImageIndex = game.currentQuestion + 1

    if (nextImageIndex >= totalImages) {
        return {
            ...game,
            phase: 'final',
            currentQuestion: 0,
        }
    }

    return {
        ...game,
        currentQuestion: nextImageIndex,
    }
}

export function startFinalRound(game: GameState): GameState {
    if (game.phase !== 'image') {
        throw new Error(
            'Não é possível iniciar a rodada final antes de terminar a fase de imagem',
        )
    }

    return {
        ...game,
        phase: 'final',
        currentQuestion: 0,
    }
}

export function showFinalResults(game: GameState): GameState {
    if (game.phase !== 'final') {
        throw new Error(
            'Não é possível apresentar os resultados antes da rodada final',
        )
    }

    return {
        ...game,
        phase: 'results',
    }
}

export function finishGame(game: GameState): GameState {
    if (game.phase !== 'results') {
        throw new Error(
            'Não é possível finalizar o jogo antes de apresentar os resultados',
        )
    }

    return {
        ...game,
        phase: 'finished',
    }
}