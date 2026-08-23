import type { Player } from './player'
import type { GameQuestion } from './content'
import type {
    PlayerAnswer,
    ResolvedAnswer,
} from './questionResolver'
import {
    resolveMultipleChoiceQuestion,
} from './questionResolver'
import { processRound } from './roundProcessor'

export interface HostAnswer {
    playerId: string
    correct: boolean
}

export type GameRoundAnswer = PlayerAnswer | HostAnswer

export function processGameRound(
    players: Player[],
    question: GameQuestion,
    answers: GameRoundAnswer[],
): Player[] {
    let resolvedAnswers: ResolvedAnswer[]

    if (question.type === 'multiple_choice') {
        resolvedAnswers = resolveMultipleChoiceQuestion(
            question,
            answers as PlayerAnswer[],
        )
    } else if (
        question.type === 'anagram' ||
        question.type === 'image'
    ) {
        resolvedAnswers = answers.map((answer) => {
            const hostAnswer = answer as HostAnswer

            return {
                playerId: hostAnswer.playerId,
                correct: hostAnswer.correct,
            }
        })
    } else {
        throw new Error(
            'Tipo de pergunta ainda não suportado.',
        )
    }

    return processRound(players, resolvedAnswers)
}