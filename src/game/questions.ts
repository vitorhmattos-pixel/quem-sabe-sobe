import type {
    MultipleChoiceQuestion,
    AnagramQuestion,
    ImageQuestion,
} from './content'

export const multipleChoiceQuestions: MultipleChoiceQuestion[] = [
    {
        id: 'mc-1',
        type: 'multiple_choice',
        question: 'Qual é a capital do Brasil?',
        options: {
            A: 'São Paulo',
            B: 'Brasília',
            C: 'Rio de Janeiro',
            D: 'Salvador',
        },
        correctAnswer: 'B',
    },
    {
        id: 'mc-2',
        type: 'multiple_choice',
        question: 'Quantos lados tem um hexágono?',
        options: {
            A: '4',
            B: '5',
            C: '6',
            D: '8',
        },
        correctAnswer: 'C',
    },
    {
        id: 'mc-3',
        type: 'multiple_choice',
        question: 'Qual planeta é conhecido como Planeta Vermelho?',
        options: {
            A: 'Vênus',
            B: 'Marte',
            C: 'Júpiter',
            D: 'Saturno',
        },
        correctAnswer: 'B',
    },
]

export const anagramQuestions: AnagramQuestion[] = [
    {
        id: 'an-1',
        type: 'anagram',
        scrambled: 'SILBRA',
        answer: 'BRASIL',
    },
    {
        id: 'an-2',
        type: 'anagram',
        scrambled: 'ATOS',
        answer: 'SATO',
    },
    {
        id: 'an-3',
        type: 'anagram',
        scrambled: 'TOGATO',
        answer: 'GATO',
    },
]

export const imageQuestions: ImageQuestion[] = [
    {
        id: 'im-1',
        type: 'image',
        imageUrl: '/images/question-1.jpg',
        answer: 'Brasil',
    },
    {
        id: 'im-2',
        type: 'image',
        imageUrl: '/images/question-2.jpg',
        answer: 'Brasil',
    },
]

export const gameQuestions = {
    multipleChoice: multipleChoiceQuestions,
    anagram: anagramQuestions,
    image: imageQuestions,
}