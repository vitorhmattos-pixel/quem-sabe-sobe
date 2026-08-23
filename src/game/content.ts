export type QuestionType =
    | 'multiple_choice'
    | 'anagram'
    | 'image'

export type MultipleChoiceOption =
    | 'A'
    | 'B'
    | 'C'
    | 'D'

export interface MultipleChoiceQuestion {
    id: string
    type: 'multiple_choice'
    question: string
    options: {
        A: string
        B: string
        C: string
        D: string
    }
    correctAnswer: MultipleChoiceOption
}

export interface AnagramQuestion {
    id: string
    type: 'anagram'
    scrambled: string
    answer: string
}

export interface ImageQuestion {
    id: string
    type: 'image'
    imageUrl: string
    answer: string
}

export type GameQuestion =
    | MultipleChoiceQuestion
    | AnagramQuestion
    | ImageQuestion