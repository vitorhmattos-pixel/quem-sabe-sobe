import type { GameQuestion } from './content'
import type { GameState } from './gameState'
import type { GameRoundAnswer } from './gameRound'
import { processGameRound } from './gameRound'
import {
    nextQuestion,
    nextAnagramWord,
    nextImage,
} from './gameState'
import {
    multipleChoiceQuestions,
    anagramQuestions,
    imageQuestions,
} from './questions'

export function processCurrentRound(
    game: GameState,
    question: GameQuestion,
    answers: GameRoundAnswer[],
): GameState {
    const players = processGameRound(
        game.players,
        question,
        answers,
    )

    const updatedGame: GameState = {
        ...game,
        players,
    }

    if (game.phase === 'multiple-choice') {
        return nextQuestion(
            updatedGame,
            multipleChoiceQuestions.length,
        )
    }

    if (game.phase === 'anagram') {
        return nextAnagramWord(
            updatedGame,
            anagramQuestions.length,
        )
    }

    if (game.phase === 'image') {
        return nextImage(
            updatedGame,
            imageQuestions.length,
        )
    }

    throw new Error(
        'Não é possível processar uma rodada nesta fase.',
    )
}