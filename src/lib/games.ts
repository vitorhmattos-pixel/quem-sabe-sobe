import { supabase } from './supabase'
import { ensureAnonymousAuth } from './auth'
import type {
  AnswerStatus,
  Game,
  Player,
  PlayerAnswer,
  Round,
  RoundItemStatus,
} from '../types/game'

export type MultipleChoiceOption = 'A' | 'B' | 'C'

export interface WarmupResult {
  playerId: string
  correct: boolean
  position: number
  createdAt: string
}

export interface WarmupQuestion {
  answer: string | null
  roundId: string
  roundItemId: string
  sequence: number
  totalItems: number
  questionId: string
  question: string
  selectedPlayerId: string | null
  status: RoundItemStatus
}

export interface CurrentImageItem {
  roundId: string
  roundItemId: string
  imageId: string
  sequence: number
  totalItems: number
  storagePath: string
  imageUrl: string
  answer: string
  selectedPlayerId: string | null
  selectedAt: string | null
  presentedAt: string | null
  resultCorrect: boolean | null
  status: RoundItemStatus
}

export interface CurrentMultipleChoiceItem {
  roundId: string
  roundItemId: string
  questionId: string
  sequence: number
  totalItems: number
  question: string
  answerA: string
  answerB: string
  answerC: string
  correctAnswer: MultipleChoiceOption
  confirmAnswer: boolean
  status: RoundItemStatus
}

export interface CurrentAnagramItem {
  roundId: string
  roundItemId: string
  anagramId: string
  sequence: number
  totalItems: number
  scrambled: string
  answer: string
  selectedPlayerId: string | null
  selectedAt: string | null
  presentedAt: string | null
  status: RoundItemStatus
  resultCorrect: boolean | null
}

export interface SpeedState {
  round: Round
  item: CurrentMultipleChoiceItem | null
  answeredCount: number
  correctCount: number
  remainingSeconds: number
  finished: boolean
}

export interface SpeedPlayerResult {
  playerId: string
  name: string
  correctCount: number
  answeredCount: number
}


export interface RoundPoint {
  playerId: string
  points: number
}

export async function getRoundPoints(
  gameId: string,
  roundNumber: number,
): Promise<RoundPoint[]> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, roundNumber)
  if (!round) return []
  const { data, error } = await supabase
    .from('score_history')
    .select('player_id,points')
    .eq('round_id', round.id)
  if (error) throw error
  return (data ?? []).map((row) => ({
    playerId: row.player_id as string,
    points: Number(row.points ?? 0),
  }))
}


export async function getWarmupResults(
  gameId: string,
): Promise<WarmupResult[]> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, 0)
  if (!round?.started_at) return []

  let query = supabase
    .from('game_events')
    .select('player_id,payload,created_at')
    .eq('game_id', gameId)
    .eq('event_type', 'answer_validated')
    .gte('created_at', round.started_at)
    .order('created_at', { ascending: true })

  if (round.finished_at) {
    query = query.lte('created_at', round.finished_at)
  }

  const { data, error } = await query
  if (error) throw error

  return (data ?? []).flatMap((row) => {
    const payload = row.payload as Record<string, unknown> | null
    const playerId = row.player_id as string | null
    const correct = payload?.correct
    const position = payload?.position

    if (!playerId || typeof correct !== 'boolean' || typeof position !== 'number') {
      return []
    }

    return [{
      playerId,
      correct,
      position,
      createdAt: row.created_at as string,
    }]
  })
}

export interface ContentFilterOption {
  category: string
  questionCount: number
  imageCount: number
  anagramCount: number
  warmupCount: number
}

export type GameContentFilter = {
  categories: string[]
  difficultyMin: number | null
  difficultyMax: number | null
}

export async function getContentFilterOptions(): Promise<ContentFilterOption[]> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc('get_content_filter_options_v2')
  if (error) throw error
  return (data ?? []).map((row: Record<string, unknown>) => ({
    category: String(row.category ?? ''),
    questionCount: Number(row.question_count ?? 0),
    imageCount: Number(row.image_count ?? 0),
    anagramCount: Number(row.anagram_count ?? 0),
    warmupCount: Number(row.warmup_count ?? 0),
  }))
}

export async function createGame(
  playerLimit: number,
  filter: GameContentFilter = { categories: [], difficultyMin: null, difficultyMax: null },
): Promise<Game> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc('create_game', {
    p_player_limit: playerLimit,
    p_categories: filter.categories,
    p_difficulty_min: filter.difficultyMin,
    p_difficulty_max: filter.difficultyMax,
  })
  if (error) throw error
  if (!data) throw new Error('O Supabase não retornou a partida criada.')
  return data as Game
}

export async function joinGame(gameCode: string, name: string): Promise<Player> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc('join_game', {
    p_game_code: gameCode,
    p_name: name,
  })
  if (error) throw error
  if (!data) throw new Error('O Supabase não retornou o jogador criado.')
  return data as Player
}

export async function getGame(gameId: string): Promise<Game> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.from('games').select('*').eq('id', gameId).single()
  if (error) throw error
  return data as Game
}

export async function getGameByCode(gameCode: string): Promise<Game> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('code', gameCode.trim().toUpperCase())
    .single()
  if (error) throw error
  return data as Game
}

export async function getGamePlayers(gameId: string): Promise<Player[]> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('game_id', gameId)
    .order('joined_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as Player[]
}

export async function getCurrentPlayer(gameId: string): Promise<Player | null> {
  await ensureAnonymousAuth()
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!authData.user) return null
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('game_id', gameId)
    .eq('user_id', authData.user.id)
    .maybeSingle()
  if (error) throw error
  return data as Player | null
}

export async function isCurrentUserHost(game: Game): Promise<boolean> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return Boolean(data.user && game.host_user_id === data.user.id)
}

export async function getRound(gameId: string, roundNumber: number): Promise<Round | null> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase
    .from('rounds')
    .select('*')
    .eq('game_id', gameId)
    .eq('number', roundNumber)
    .maybeSingle()
  if (error) throw error
  return data as Round | null
}

async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw error
  if (data === null || data === undefined) throw new Error(`A operação ${name} não retornou resultado.`)
  return data as T
}

export const startGame = (gameId: string) => rpc<Game>('start_game', { p_game_id: gameId })
export const createWarmupRound = (gameId: string) => rpc<Round>('create_warmup_round', { p_game_id: gameId })
export const nextWarmupQuestion = (gameId: string) => rpc('next_warmup_question', { p_game_id: gameId })
export const claimWarmupAnswer = (roundItemId: string) => rpc<string>('claim_warmup_answer', { p_round_item_id: roundItemId })
export const resolveWarmupAnswer = (roundItemId: string, correct: boolean) => rpc<number>('resolve_warmup_answer', { p_round_item_id: roundItemId, p_correct: correct })

export const createImageRound = (gameId: string) => rpc<Round>('create_image_round', { p_game_id: gameId })
export const nextImageItem = (gameId: string) => rpc('next_image_item', { p_game_id: gameId })
export const claimImageAnswer = (roundItemId: string) => rpc<string>('claim_image_answer', { p_round_item_id: roundItemId })
export const resolveImageAnswer = (roundItemId: string, correct: boolean) => rpc<number>('resolve_image_answer', { p_round_item_id: roundItemId, p_correct: correct })
export const finishImageRound = (gameId: string) => rpc<Round>('finish_image_round', { p_game_id: gameId })

export const createAnagramRound = (gameId: string) => rpc<Round>('create_anagram_round', { p_game_id: gameId })
export const nextAnagramItem = (gameId: string) => rpc('next_anagram_item', { p_game_id: gameId })
export const claimAnagramAnswer = (roundItemId: string) => rpc<string>('claim_anagram_answer', { p_round_item_id: roundItemId })
export const resolveAnagramAnswer = (roundItemId: string, correct: boolean) => rpc<number>('resolve_anagram_answer', { p_round_item_id: roundItemId, p_correct: correct })
export const finishAnagramRound = (gameId: string) => rpc<Round>('finish_anagram_round', { p_game_id: gameId })

export const createMultipleChoiceRound = (gameId: string, roundNumber = 2) =>
  rpc<Round>('create_multiple_choice_round', { p_game_id: gameId, p_round_number: roundNumber })
export const saveMultipleChoiceAnswer = (roundItemId: string, selected: MultipleChoiceOption) =>
  rpc<PlayerAnswer>('save_multiple_choice_answer', { p_round_item_id: roundItemId, p_selected_answer: selected })
export const confirmMultipleChoiceAnswer = (roundItemId: string) =>
  rpc<PlayerAnswer>('confirm_multiple_choice_answer', { p_round_item_id: roundItemId })
export const validateMultipleChoiceItem = (roundItemId: string) =>
  rpc<number>('validate_multiple_choice_item', { p_round_item_id: roundItemId })
export const nextMultipleChoiceItem = (gameId: string, roundNumber: number) =>
  rpc('next_multiple_choice_item', { p_game_id: gameId, p_round_number: roundNumber })
export const finishMultipleChoiceRound = (gameId: string, roundNumber: number) =>
  rpc<Round>('finish_multiple_choice_round', { p_game_id: gameId, p_round_number: roundNumber })

export const createSpeedRound = (gameId: string) => rpc<Round>('create_speed_round', { p_game_id: gameId })
export const submitSpeedAnswer = (roundItemId: string, selected: MultipleChoiceOption) =>
  rpc<boolean>('submit_speed_answer', { p_round_item_id: roundItemId, p_selected_answer: selected })
export const finishSpeedRound = (gameId: string) => rpc<Round>('finish_speed_round', { p_game_id: gameId })
export const getSpeedRemainingSeconds = (gameId: string) =>
  rpc<number>('get_speed_remaining_seconds', { p_game_id: gameId })

export async function getSpeedResultStage(gameId: string): Promise<number> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, 5)
  return round?.result_stage ?? 0
}

export const setSpeedResultStage = (gameId: string, stage: 1 | 2) =>
  rpc<Round>('set_speed_result_stage', { p_game_id: gameId, p_stage: stage })
export const finishGame = (gameId: string) => rpc<Game>('finish_game', { p_game_id: gameId })

export async function getCurrentWarmupQuestion(gameId: string): Promise<WarmupQuestion | null> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, 0)
  if (!round || round.status !== 'active') return null
  const { data: item, error } = await supabase
    .from('round_items')
    .select('id,content_id,sequence,selected_player_id,status')
    .eq('round_id', round.id)
    .in('status', ['active', 'player_answering'])
    .order('sequence', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!item) return null
  const { data: question, error: questionError } = await supabase.rpc('get_warmup_content', { p_round_item_id: item.id })
  if (questionError) throw questionError
  if (!question) throw new Error('Pergunta de aquecimento não encontrada.')
  return {
    answer: typeof question.answer === 'string' ? question.answer : null,
    roundId: round.id,
    roundItemId: item.id,
    sequence: item.sequence,
    totalItems: round.item_count,
    questionId: question.id,
    question: question.question,
    selectedPlayerId: item.selected_player_id,
    status: item.status as RoundItemStatus,
  }
}

export async function getCurrentImageItem(gameId: string): Promise<CurrentImageItem | null> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, 1)
  if (!round || round.status !== 'active') return null
  const { data: item, error } = await supabase
    .from('round_items')
    .select('id,content_id,sequence,selected_player_id,selected_at,presented_at,status,result_correct')
    .eq('round_id', round.id)
    .in('status', ['active', 'player_answering', 'result'])
    // Sempre pega o item mais recente da rodada. Isso evita a tela principal
    // voltar momentaneamente para o item anterior durante a troca de imagens.
    .order('sequence', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!item) return null
  const { data: image, error: imageError } = await supabase.rpc('get_image_content', { p_round_item_id: item.id })
  if (imageError) throw imageError
  let imageUrl = image.storage_path as string
  if (!imageUrl.startsWith('/') && !/^https?:\/\//.test(imageUrl)) {
    imageUrl = supabase.storage.from('game-images').getPublicUrl(imageUrl).data.publicUrl
  }
  return {
    roundId: round.id,
    roundItemId: item.id,
    imageId: image.id,
    sequence: item.sequence,
    totalItems: round.item_count,
    storagePath: image.storage_path,
    imageUrl,
    answer: image.answer,
    selectedPlayerId: item.selected_player_id,
    selectedAt: item.selected_at,
    presentedAt: item.presented_at,
    resultCorrect: item.result_correct ?? null,
    status: item.status as RoundItemStatus,
  }
}

export async function getCurrentMultipleChoiceItem(gameId: string, roundNumber: number): Promise<CurrentMultipleChoiceItem | null> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, roundNumber)
  if (!round || round.status !== 'active') return null
  const { data: item, error } = await supabase
    .from('round_items')
    .select('id,content_id,sequence,status')
    .eq('round_id', round.id)
    .in('status', ['active', 'result'])
    .order('sequence', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!item) return null
  const { data: q, error: qError } = await supabase.rpc('get_multiple_choice_content', { p_round_item_id: item.id })
  if (qError) throw qError
  return {
    roundId: round.id,
    roundItemId: item.id,
    questionId: q.id,
    sequence: item.sequence,
    totalItems: round.item_count,
    question: q.question,
    answerA: q.answer_a,
    answerB: q.answer_b,
    answerC: q.answer_c,
    correctAnswer: q.correct_answer as MultipleChoiceOption,
    confirmAnswer: round.confirm_answer,
    status: item.status as RoundItemStatus,
  }
}

export async function getCurrentAnagramItem(gameId: string): Promise<CurrentAnagramItem | null> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, 3)
  if (!round || round.status !== 'active') return null
  const { data: item, error } = await supabase
    .from('round_items')
    .select('id,content_id,sequence,selected_player_id,selected_at,presented_at,status,result_correct')
    .eq('round_id', round.id)
    .in('status', ['active', 'player_answering', 'result'])
    .order('sequence', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!item) return null
  const { data: a, error: aError } = await supabase.rpc('get_anagram_content', { p_round_item_id: item.id })
  if (aError) throw aError
  return {
    roundId: round.id,
    roundItemId: item.id,
    anagramId: a.id,
    sequence: item.sequence,
    totalItems: round.item_count,
    scrambled: a.scrambled,
    answer: a.answer,
    selectedPlayerId: item.selected_player_id,
    selectedAt: item.selected_at,
    presentedAt: item.presented_at,
    status: item.status as RoundItemStatus,
    resultCorrect: item.result_correct ?? null,
  }
}

export async function getMyAnswer(roundItemId: string, playerId: string): Promise<PlayerAnswer | null> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase
    .from('answers').select('*').eq('round_item_id', roundItemId).eq('player_id', playerId).maybeSingle()
  if (error) throw error
  return data as PlayerAnswer | null
}

export async function getItemAnswers(roundItemId: string): Promise<PlayerAnswer[]> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc('get_item_answers_secure', { p_round_item_id: roundItemId })
  if (error) throw error
  return (data ?? []) as PlayerAnswer[]
}

export function isAnswerLocked(status: AnswerStatus | undefined): boolean {
  return status === 'confirmed' || status === 'correct' || status === 'incorrect'
}

export async function getSpeedState(gameId: string, playerId: string): Promise<SpeedState | null> {
  await ensureAnonymousAuth()
  const round = await getRound(gameId, 5)
  if (!round || round.status !== 'active') return null
  const { data: items, error: itemError } = await supabase
    .from('round_items').select('id,content_id,sequence,status').eq('round_id', round.id).order('sequence')
  if (itemError) throw itemError
  const itemIds = (items ?? []).map((item) => item.id)
  let answers: PlayerAnswer[] = []
  if (itemIds.length > 0) {
    const { data, error } = await supabase
      .from('answers').select('*').eq('player_id', playerId).in('round_item_id', itemIds)
    if (error) throw error
    answers = (data ?? []) as PlayerAnswer[]
  }
  const answered = new Set(answers.map((a) => a.round_item_id))
  const nextItem = (items ?? []).find((item) => !answered.has(item.id))
  let item: CurrentMultipleChoiceItem | null = null
  if (nextItem) {
    const { data: q, error: qError } = await supabase.rpc('get_multiple_choice_content', { p_round_item_id: nextItem.id })
    if (qError) throw qError
    item = {
      roundId: round.id,
      roundItemId: nextItem.id,
      questionId: q.id,
      sequence: nextItem.sequence,
      totalItems: round.item_count,
      question: q.question,
      answerA: q.answer_a,
      answerB: q.answer_b,
      answerC: q.answer_c,
      correctAnswer: q.correct_answer as MultipleChoiceOption,
      confirmAnswer: round.confirm_answer,
      status: nextItem.status as RoundItemStatus,
    }
  }
  const remainingSeconds = Math.max(0, Math.min(60, await getSpeedRemainingSeconds(gameId)))
  return {
    round,
    item,
    answeredCount: answers.length,
    correctCount: answers.filter((a) => a.correct).length,
    remainingSeconds,
    finished: remainingSeconds <= 0 || !item,
  }
}

export async function getSpeedResults(gameId: string): Promise<SpeedPlayerResult[]> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc('get_speed_results_secure', { p_game_id: gameId })
  if (error) throw error
  return (data ?? []) as SpeedPlayerResult[]
}

export const debugJumpRound = (gameId: string, roundNumber: number) => rpc('debug_jump_round', { p_game_id: gameId, p_round_number: roundNumber })

export interface SpeedReview {
  stage: number
  index: number
  total: number
  revealed: boolean
  question: string | null
  sequence: number | null
  options: Record<MultipleChoiceOption, string>
  correct: MultipleChoiceOption | null
  answers: { playerId: string; name: string; selected: MultipleChoiceOption | null; correct: boolean | null }[]
}
export async function getSpeedReview(gameId: string): Promise<SpeedReview | null> {
  await ensureAnonymousAuth()
  const { data, error } = await supabase.rpc('get_speed_review', { p_game_id: gameId })
  if (error) throw error
  return data as SpeedReview | null
}
export const advanceSpeedReview = (gameId: string, review: SpeedReview | null) => rpc<Round>('advance_speed_review', { p_game_id: gameId, p_stage: review?.stage ?? 0, p_index: review?.index ?? 0, p_revealed: review?.revealed ?? false })
