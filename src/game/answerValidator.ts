export type AnswerOption = 'A' | 'B' | 'C' | 'D'

export function validateMultipleChoiceAnswer(
    playerAnswer: string,
    correctAnswer: AnswerOption,
): boolean {
    const normalizedAnswer = playerAnswer.trim().toUpperCase()

    if (!['A', 'B', 'C', 'D'].includes(normalizedAnswer)) {
        return false
    }

    return normalizedAnswer === correctAnswer
}