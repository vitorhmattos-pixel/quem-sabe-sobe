import { describe, expect, it } from 'vitest'
import type {
    AnagramQuestion,
    GameQuestion,
    ImageQuestion,
    MultipleChoiceQuestion,
} from './content'

describe('content', () => {
    it('representa uma pergunta de múltipla escolha', () => {
        const question: MultipleChoiceQuestion = {
            id: 'q1',
            type: 'multiple_choice',
            question: 'Qual é a capital do Brasil?',
            options: {
                A: 'São Paulo',
                B: 'Brasília',
                C: 'Rio de Janeiro',
                D: 'Salvador',
            },
            correctAnswer: 'B',
        }

        expect(question.type).toBe('multiple_choice')
        expect(question.options.A).toBe('São Paulo')
        expect(question.options.B).toBe('Brasília')
        expect(question.options.C).toBe('Rio de Janeiro')
        expect(question.options.D).toBe('Salvador')
        expect(question.correctAnswer).toBe('B')
    })

    it('representa uma pergunta de anagrama', () => {
        const question: AnagramQuestion = {
            id: 'a1',
            type: 'anagram',
            scrambled: 'SÍLABRA',
            answer: 'BRASIL',
        }

        expect(question.type).toBe('anagram')
        expect(question.scrambled).toBe('SÍLABRA')
        expect(question.answer).toBe('BRASIL')
    })

    it('representa uma pergunta com imagem', () => {
        const question: ImageQuestion = {
            id: 'i1',
            type: 'image',
            imageUrl: '/images/question-1.jpg',
            answer: 'Brasil',
        }

        expect(question.type).toBe('image')
        expect(question.imageUrl).toBe('/images/question-1.jpg')
        expect(question.answer).toBe('Brasil')
    })

    it('aceita qualquer tipo de pergunta como GameQuestion', () => {
        const questions: GameQuestion[] = [
            {
                id: 'q1',
                type: 'multiple_choice',
                question: 'Pergunta',
                options: {
                    A: 'A',
                    B: 'B',
                    C: 'C',
                    D: 'D',
                },
                correctAnswer: 'A',
            },
            {
                id: 'a1',
                type: 'anagram',
                scrambled: 'ABCD',
                answer: 'ABCD',
            },
            {
                id: 'i1',
                type: 'image',
                imageUrl: '/image.jpg',
                answer: 'Resposta',
            },
        ]

        expect(questions).toHaveLength(3)
    })
})