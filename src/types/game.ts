export type GameStatus =
  | 'waiting'
  | 'warming_up'
  | 'playing'
  | 'final_round'
  | 'finished'
  | 'cancelled'

export type RoundType =
  | 'warmup'
  | 'image'
  | 'multiple_choice'
  | 'anagram'
  | 'speed'

export type RoundStatus =
  | 'waiting'
  | 'ready'
  | 'active'
  | 'result'
  | 'finished'

export type RoundItemStatus =
  | 'waiting'
  | 'active'
  | 'player_answering'
  | 'result'
  | 'finished'

export type AnswerStatus =
  | 'pending'
  | 'confirmed'
  | 'correct'
  | 'incorrect'

export type Player = {
  id: string
  game_id: string
  name: string
  position: number | null
  score: number
  connected: boolean
  user_id?: string | null
}

export type Game = {
  id: string
  code: string
  status: GameStatus
  player_limit: number
  current_round: number
  current_item: number
  host_user_id?: string | null
  content_categories?: string[]
  content_difficulty_min?: number | null
  content_difficulty_max?: number | null
  started_at?: string | null
  finished_at?: string | null
}

export type Round = {
  id: string
  game_id: string
  number: number
  type: RoundType
  status: RoundStatus
  item_count: number
  confirm_answer: boolean
  started_at: string | null
  finished_at: string | null
  result_stage?: number
}

export type PlayerAnswer = {
  id: string
  round_item_id: string
  player_id: string
  selected_answer: string | null
  status: AnswerStatus
  correct: boolean | null
  answered_at: string | null
  confirmed_at: string | null
}
