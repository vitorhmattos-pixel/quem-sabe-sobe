import type { GameQuestion } from './content'
import { validateMultipleChoiceAnswer } from './answerValidator'

export interface PlayerAnswer {
    playerId: string
    answer: string
}

export interface ResolvedAnswer {
    playerId: string
    correct: boolean
}

export function resolveMultipleChoiceQuestion(
    question: GameQuestion,
    answers: PlayerAnswer[],
): ResolvedAnswer[] {
    if (question.type !== 'multiple_choice') {
        throw new Error(
            'A pergunta precisa ser de múltipla escolha.',
        )
    }

    return answers.map((answer) => ({
        playerId: answer.playerId,
        correct: validateMultipleChoiceAnswer(
            answer.answer,
            question.correctAnswer,
        ),
    }))
}