import { describe, expect, it } from 'vitest'
import { validateMultipleChoiceAnswer } from './answerValidator'

describe('answerValidator', () => {
    it('considera correta a alternativa escolhida corretamente', () => {
        expect(
            validateMultipleChoiceAnswer('B', 'B'),
        ).toBe(true)
    })

    it('considera incorreta uma alternativa diferente da resposta correta', () => {
        expect(
            validateMultipleChoiceAnswer('A', 'B'),
        ).toBe(false)
    })

    it('aceita letras minúsculas', () => {
        expect(
            validateMultipleChoiceAnswer('b', 'B'),
        ).toBe(true)
    })

    it('ignora espaços antes e depois da resposta', () => {
        expect(
            validateMultipleChoiceAnswer('  B  ', 'B'),
        ).toBe(true)
    })

    it('considera inválida uma resposta que não seja A, B, C ou D', () => {
        expect(
            validateMultipleChoiceAnswer('E', 'B'),
        ).toBe(false)
    })

    it('considera inválida uma resposta vazia', () => {
        expect(
            validateMultipleChoiceAnswer('', 'B'),
        ).toBe(false)
    })
})