import { describe, expect, it } from 'vitest'
import {
    multipleChoiceQuestions,
    anagramQuestions,
    imageQuestions,
    gameQuestions,
} from './questions'

describe('questions', () => {
    it('possui perguntas de múltipla escolha', () => {
        expect(multipleChoiceQuestions.length).toBeGreaterThan(0)

        for (const question of multipleChoiceQuestions) {
            expect(question.type).toBe('multiple_choice')
            expect(question.id).toBeTruthy()
            expect(question.question).toBeTruthy()
            expect(Object.keys(question.options)).toEqual(['A', 'B', 'C', 'D'])
            expect(question.correctAnswer).toBeTruthy()
        }
    })

    it('possui perguntas de anagrama', () => {
        expect(anagramQuestions.length).toBeGreaterThan(0)

        for (const question of anagramQuestions) {
            expect(question.type).toBe('anagram')
            expect(question.id).toBeTruthy()
            expect(question.scrambled).toBeTruthy()
            expect(question.answer).toBeTruthy()
        }
    })

    it('possui perguntas de imagem', () => {
        expect(imageQuestions.length).toBeGreaterThan(0)

        for (const question of imageQuestions) {
            expect(question.type).toBe('image')
            expect(question.id).toBeTruthy()
            expect(question.imageUrl).toBeTruthy()
            expect(question.answer).toBeTruthy()
        }
    })

    it('organiza todas as perguntas por tipo', () => {
        expect(gameQuestions.multipleChoice).toBe(
            multipleChoiceQuestions,
        )

        expect(gameQuestions.anagram).toBe(
            anagramQuestions,
        )

        expect(gameQuestions.image).toBe(
            imageQuestions,
        )
    })
})