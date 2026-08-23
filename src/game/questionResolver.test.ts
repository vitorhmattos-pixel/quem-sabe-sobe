import { describe, expect, it } from 'vitest'
import {
    resolveMultipleChoiceQuestion,
} from './questionResolver'
import { multipleChoiceQuestions } from './questions'

describe('resolveMultipleChoiceQuestion', () => {
    it('identifica quais jogadores acertaram a pergunta', () => {
        const question = multipleChoiceQuestions[0]

        const result = resolveMultipleChoiceQuestion(
            question,
            [
                { playerId: 'A', answer: 'B' },
                { playerId: 'B', answer: 'A' },
                { playerId: 'C', answer: 'B' },
            ],
        )

        expect(result).toEqual([
            { playerId: 'A', correct: true },
            { playerId: 'B', correct: false },
            { playerId: 'C', correct: true },
        ])
    })

    it('aceita respostas em letras minúsculas', () => {
        const question = multipleChoiceQuestions[0]

        const result = resolveMultipleChoiceQuestion(
            question,
            [
                { playerId: 'A', answer: 'b' },
            ],
        )

        expect(result).toEqual([
            { playerId: 'A', correct: true },
        ])
    })

    it('considera incorreta uma resposta inválida', () => {
        const question = multipleChoiceQuestions[0]

        const result = resolveMultipleChoiceQuestion(
            question,
            [
                { playerId: 'A', answer: 'E' },
            ],
        )

        expect(result).toEqual([
            { playerId: 'A', correct: false },
        ])
    })

    it('mantém jogadores que não responderam como incorretos', () => {
        const question = multipleChoiceQuestions[0]

        const result = resolveMultipleChoiceQuestion(
            question,
            [
                { playerId: 'A', answer: 'B' },
            ],
        )

        expect(result).toEqual([
            { playerId: 'A', correct: true },
        ])
    })
})