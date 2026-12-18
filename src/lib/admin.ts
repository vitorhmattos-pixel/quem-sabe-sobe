import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'

export interface AdminQuestion {
  id: string
  question: string
  answer_a: string
  answer_b: string
  answer_c: string
  correct_answer: 'A' | 'B' | 'C'
  category: string | null
  difficulty: number | null
  active: boolean
  used: boolean
  created_at: string
}

export interface AdminQuestionInput {
  question: string
  answerA: string
  answerB: string
  answerC: string
  correctAnswer: 'A' | 'B' | 'C'
  category: string
  difficulty: number | null
  active: boolean
}

export interface AdminDashboardStats {
  warmup: { total: number; active: number; inactive: number }
  questions: { total: number; active: number; inactive: number }
  anagrams: { total: number; active: number; inactive: number }
  images: { total: number; active: number; inactive: number }
  categories: Array<{ category: string; count: number }>
}

export async function adminSignIn(email: string, password: string): Promise<Session> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  })

  if (error) throw error
  if (!data.session) throw new Error('Não foi possível iniciar a sessão administrativa.')

  const allowed = await isCurrentUserAdmin()
  if (!allowed) {
    await supabase.auth.signOut()
    throw new Error('Este usuário não possui acesso administrativo.')
  }

  return data.session
}

export async function adminSignOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function getCurrentAuthUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return data.user
}

export async function isCurrentUserAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_admin')
  if (error) {
    // Sem sessão ou migration ainda não aplicada deve resultar em "não admin".
    console.error(error)
    return false
  }
  return data === true
}

export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  const [questions, anagrams, images, warmup] = await Promise.all([
    supabase.from('questions').select('active, category'),
    supabase.from('anagrams').select('active'),
    supabase.from('images').select('active'),
    supabase.from('warmup_questions').select('active'),
  ])

  if (questions.error) throw questions.error
  if (anagrams.error) throw anagrams.error
  if (images.error) throw images.error
  if (warmup.error) throw warmup.error

  const q = questions.data ?? []
  const a = anagrams.data ?? []
  const i = images.data ?? []
  const categoryMap = new Map<string, number>()

  for (const item of q) {
    const category = item.category?.trim() || 'Sem categoria'
    categoryMap.set(category, (categoryMap.get(category) ?? 0) + 1)
  }

  return {
    warmup: { total: (warmup.data ?? []).length, active: (warmup.data ?? []).filter(item => item.active).length, inactive: (warmup.data ?? []).filter(item => !item.active).length },
    questions: {
      total: q.length,
      active: q.filter((item) => item.active).length,
      inactive: q.filter((item) => !item.active).length,
    },
    anagrams: {
      total: a.length,
      active: a.filter((item) => item.active).length,
      inactive: a.filter((item) => !item.active).length,
    },
    images: {
      total: i.length,
      active: i.filter((item) => item.active).length,
      inactive: i.filter((item) => !item.active).length,
    },
    categories: [...categoryMap.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((left, right) => right.count - left.count || left.category.localeCompare(right.category)),
  }
}

export async function listAdminQuestions(): Promise<AdminQuestion[]> {
  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as AdminQuestion[]
}

function normalizeQuestionInput(input: AdminQuestionInput) {
  const question = input.question.trim()
  const answerA = input.answerA.trim()
  const answerB = input.answerB.trim()
  const answerC = input.answerC.trim()

  if (!question || !answerA || !answerB || !answerC) {
    throw new Error('Pergunta e as três alternativas são obrigatórias.')
  }

  if (input.difficulty !== null && (input.difficulty < 1 || input.difficulty > 5)) {
    throw new Error('A dificuldade deve ficar entre 1 e 5.')
  }

  return {
    question,
    answer_a: answerA,
    answer_b: answerB,
    answer_c: answerC,
    correct_answer: input.correctAnswer,
    category: input.category.trim() || null,
    difficulty: input.difficulty,
    active: input.active,
    used: false,
  }
}

export async function createAdminQuestion(input: AdminQuestionInput): Promise<AdminQuestion> {
  const { data, error } = await supabase
    .from('questions')
    .insert(normalizeQuestionInput(input))
    .select('*')
    .single()

  if (error) throw error
  return data as AdminQuestion
}

export async function updateAdminQuestion(id: string, input: AdminQuestionInput): Promise<AdminQuestion> {
  const { data, error } = await supabase
    .from('questions')
    .update(normalizeQuestionInput(input))
    .eq('id', id)
    .select('*')
    .single()

  if (error) throw error
  return data as AdminQuestion
}

export async function duplicateAdminQuestion(question: AdminQuestion): Promise<AdminQuestion> {
  return createAdminQuestion({
    question: `${question.question} (cópia)`,
    answerA: question.answer_a,
    answerB: question.answer_b,
    answerC: question.answer_c,
    correctAnswer: question.correct_answer,
    category: question.category ?? '',
    difficulty: question.difficulty,
    active: false,
  })
}

export async function setAdminQuestionActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase
    .from('questions')
    .update({ active })
    .eq('id', id)

  if (error) throw error
}

export async function deleteAdminQuestion(id: string): Promise<void> {
  const { count, error: usageError } = await supabase
    .from('round_items')
    .select('id', { count: 'exact', head: true })
    .eq('content_type', 'question')
    .eq('content_id', id)

  if (usageError) throw usageError
  if ((count ?? 0) > 0) {
    throw new Error('Esta pergunta já foi usada em uma partida. Desative-a em vez de excluir para preservar o histórico.')
  }

  const { error } = await supabase.from('questions').delete().eq('id', id)
  if (error) throw error
}

export interface AdminAnagram {
  id: string
  word: string | null
  scrambled: string | null
  answer: string | null
  category: string | null
  difficulty: number | null
  active: boolean
  used: boolean
  created_at: string
}

export interface AdminAnagramInput {
  answer: string
  scrambled: string
  category: string
  difficulty: number | null
  active: boolean
}

export async function listAdminAnagrams(): Promise<AdminAnagram[]> {
  const { data, error } = await supabase
    .from('anagrams')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as AdminAnagram[]
}

function comparableAnagramCharacters(value: string): string[] {
  return Array.from(value.trim().toLocaleUpperCase('pt-BR'))
    .filter((character) => !/\s/u.test(character))
    .sort((left, right) => left.localeCompare(right, 'pt-BR'))
}

function normalizeAnagramInput(input: AdminAnagramInput) {
  const answer = input.answer.trim()
  const scrambled = input.scrambled.trim()

  if (!answer || !scrambled) {
    throw new Error('Palavra/resposta e anagrama são obrigatórios.')
  }

  if (input.difficulty !== null && (input.difficulty < 1 || input.difficulty > 5)) {
    throw new Error('A dificuldade deve ficar entre 1 e 5.')
  }

  const answerCharacters = comparableAnagramCharacters(answer)
  const scrambledCharacters = comparableAnagramCharacters(scrambled)
  if (
    answerCharacters.length !== scrambledCharacters.length ||
    answerCharacters.some((character, index) => character !== scrambledCharacters[index])
  ) {
    throw new Error('O anagrama precisa usar exatamente as mesmas letras da resposta.')
  }

  return {
    word: answer,
    answer,
    scrambled,
    category: input.category.trim() || null,
    difficulty: input.difficulty,
    active: input.active,
    used: false,
  }
}

export async function createAdminAnagram(input: AdminAnagramInput): Promise<AdminAnagram> {
  const { data, error } = await supabase
    .from('anagrams')
    .insert(normalizeAnagramInput(input))
    .select('*')
    .single()

  if (error) throw error
  return data as AdminAnagram
}

export async function updateAdminAnagram(id: string, input: AdminAnagramInput): Promise<AdminAnagram> {
  const { data, error } = await supabase
    .from('anagrams')
    .update(normalizeAnagramInput(input))
    .eq('id', id)
    .select('*')
    .single()

  if (error) throw error
  return data as AdminAnagram
}

export async function duplicateAdminAnagram(anagram: AdminAnagram): Promise<AdminAnagram> {
  return createAdminAnagram({
    answer: anagram.answer ?? anagram.word ?? '',
    scrambled: anagram.scrambled ?? '',
    category: anagram.category ?? '',
    difficulty: anagram.difficulty,
    active: false,
  })
}

export async function setAdminAnagramActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase
    .from('anagrams')
    .update({ active })
    .eq('id', id)

  if (error) throw error
}

export async function deleteAdminAnagram(id: string): Promise<void> {
  const { count, error: usageError } = await supabase
    .from('round_items')
    .select('id', { count: 'exact', head: true })
    .eq('content_type', 'anagram')
    .eq('content_id', id)

  if (usageError) throw usageError
  if ((count ?? 0) > 0) {
    throw new Error('Este anagrama já foi usado em uma partida. Desative-o em vez de excluir para preservar o histórico.')
  }

  const { error } = await supabase.from('anagrams').delete().eq('id', id)
  if (error) throw error
}

export interface AdminImage {
  id: string
  storage_path: string
  answer: string
  category: string | null
  difficulty: number | null
  active: boolean
  used: boolean
  created_at: string
}

export interface AdminImageInput {
  answer: string
  category: string
  difficulty: number | null
  active: boolean
  file?: File | null
}

const ADMIN_IMAGE_BUCKET = 'game-images'
const MAX_ADMIN_IMAGE_BYTES = 8 * 1024 * 1024

export function getAdminImagePublicUrl(storagePath: string): string {
  return supabase.storage.from(ADMIN_IMAGE_BUCKET).getPublicUrl(storagePath).data.publicUrl
}

export async function listAdminImages(): Promise<AdminImage[]> {
  const { data, error } = await supabase
    .from('images')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as AdminImage[]
}

function normalizeImageMetadata(input: AdminImageInput) {
  const answer = input.answer.trim()
  if (!answer) throw new Error('A resposta da imagem é obrigatória.')
  if (input.difficulty !== null && (input.difficulty < 1 || input.difficulty > 5)) {
    throw new Error('A dificuldade deve ficar entre 1 e 5.')
  }
  return {
    answer,
    category: input.category.trim() || null,
    difficulty: input.difficulty,
    active: input.active,
  }
}

function validateAdminImageFile(file: File) {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido.')
  }
  if (file.size > MAX_ADMIN_IMAGE_BYTES) {
    throw new Error('A imagem deve ter no máximo 8 MB.')
  }
}

function safeImageFileName(fileName: string): string {
  const parts = fileName.split('.')
  const extension = parts.length > 1 ? `.${parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '')}` : ''
  const base = parts.join('.')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'imagem'
  return `${base}${extension || '.jpg'}`
}

async function uploadAdminImage(file: File): Promise<string> {
  validateAdminImageFile(file)
  const path = `images/admin/${crypto.randomUUID()}-${safeImageFileName(file.name)}`
  const { error } = await supabase.storage
    .from(ADMIN_IMAGE_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    })
  if (error) throw error
  return path
}

async function removeAdminImageObject(storagePath: string): Promise<void> {
  const { error } = await supabase.storage
    .from(ADMIN_IMAGE_BUCKET)
    .remove([storagePath])
  if (error) throw error
}

export async function createAdminImage(input: AdminImageInput): Promise<AdminImage> {
  if (!input.file) throw new Error('Selecione uma imagem para enviar.')
  const metadata = normalizeImageMetadata(input)
  const storagePath = await uploadAdminImage(input.file)

  const { data, error } = await supabase
    .from('images')
    .insert({
      ...metadata,
      storage_path: storagePath,
      used: false,
    })
    .select('*')
    .single()

  if (error) {
    try { await removeAdminImageObject(storagePath) } catch (cleanupError) { console.error(cleanupError) }
    throw error
  }
  return data as AdminImage
}

export async function updateAdminImage(id: string, input: AdminImageInput, currentStoragePath: string): Promise<AdminImage> {
  const metadata = normalizeImageMetadata(input)
  let newStoragePath: string | null = null

  if (input.file) newStoragePath = await uploadAdminImage(input.file)

  const { data, error } = await supabase
    .from('images')
    .update({
      ...metadata,
      ...(newStoragePath ? { storage_path: newStoragePath } : {}),
    })
    .eq('id', id)
    .select('*')
    .single()

  if (error) {
    if (newStoragePath) {
      try { await removeAdminImageObject(newStoragePath) } catch (cleanupError) { console.error(cleanupError) }
    }
    throw error
  }

  if (newStoragePath && newStoragePath !== currentStoragePath) {
    const { count: sharedCount, error: sharedError } = await supabase
      .from('images')
      .select('id', { count: 'exact', head: true })
      .eq('storage_path', currentStoragePath)
      .neq('id', id)

    if (sharedError) {
      console.error('Não foi possível verificar referências ao arquivo anterior.', sharedError)
    } else if ((sharedCount ?? 0) === 0) {
      try {
        await removeAdminImageObject(currentStoragePath)
      } catch (cleanupError) {
        // O registro já aponta para a nova imagem. Um eventual objeto órfão pode ser removido depois pelo Storage.
        console.error('Não foi possível remover o arquivo anterior do Storage.', cleanupError)
      }
    }
  }

  return data as AdminImage
}

export async function duplicateAdminImage(image: AdminImage): Promise<AdminImage> {
  // Duplicar metadados sem duplicar bytes é intencional. Os dois registros apontam para o mesmo objeto.
  const { data, error } = await supabase
    .from('images')
    .insert({
      storage_path: image.storage_path,
      answer: `${image.answer} (cópia)`,
      category: image.category,
      difficulty: image.difficulty,
      active: false,
      used: false,
    })
    .select('*')
    .single()

  if (error) throw error
  return data as AdminImage
}

export async function setAdminImageActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase
    .from('images')
    .update({ active })
    .eq('id', id)

  if (error) throw error
}

export async function deleteAdminImage(image: AdminImage): Promise<void> {
  const { count, error: usageError } = await supabase
    .from('round_items')
    .select('id', { count: 'exact', head: true })
    .eq('content_type', 'image')
    .eq('content_id', image.id)

  if (usageError) throw usageError
  if ((count ?? 0) > 0) {
    throw new Error('Esta imagem já foi usada em uma partida. Desative-a em vez de excluir para preservar o histórico.')
  }

  // Se outro registro usa o mesmo arquivo (por exemplo, uma duplicação), não removemos o objeto.
  const { count: sharedCount, error: sharedError } = await supabase
    .from('images')
    .select('id', { count: 'exact', head: true })
    .eq('storage_path', image.storage_path)
    .neq('id', image.id)
  if (sharedError) throw sharedError

  const { error } = await supabase.from('images').delete().eq('id', image.id)
  if (error) throw error

  if ((sharedCount ?? 0) === 0) {
    try {
      await removeAdminImageObject(image.storage_path)
    } catch (storageError) {
      console.error('Registro excluído, mas não foi possível remover o arquivo do Storage.', storageError)
    }
  }
}

export type AdminRoundType = 'warmup' | 'image' | 'multiple_choice' | 'anagram' | 'speed'

export interface AdminRoundSetting {
  type: AdminRoundType
  confirm_answer: boolean
  default_item_count: number
  description: string | null
}

export interface AdminRoundSettingInput {
  defaultItemCount: number
  confirmAnswer: boolean
  description: string
}

const ADMIN_ROUND_TYPES: AdminRoundType[] = ['warmup', 'image', 'multiple_choice', 'anagram', 'speed']

export async function listAdminRoundSettings(): Promise<AdminRoundSetting[]> {
  const { data, error } = await supabase
    .from('round_type_settings')
    .select('type,confirm_answer,default_item_count,description')

  if (error) throw error

  return (data ?? [])
    .filter((item) => ADMIN_ROUND_TYPES.includes(item.type as AdminRoundType))
    .map((item) => ({ ...item, type: item.type as AdminRoundType })) as AdminRoundSetting[]
}

export async function updateAdminRoundSetting(
  type: AdminRoundType,
  input: AdminRoundSettingInput,
): Promise<AdminRoundSetting> {
  let defaultItemCount = Math.trunc(input.defaultItemCount)
  let confirmAnswer = input.confirmAnswer

  if (type === 'warmup') {
    defaultItemCount = 0
    confirmAnswer = false
  } else {
    const max = type === 'speed' ? 100 : 50
    if (!Number.isInteger(defaultItemCount) || defaultItemCount < 1 || defaultItemCount > max) {
      throw new Error(`A quantidade deve ficar entre 1 e ${max}.`)
    }
  }

  // Nesta baseline somente a múltipla escolha possui fluxo de confirmação no frontend.
  if (type !== 'multiple_choice') confirmAnswer = false

  const { data, error } = await supabase
    .from('round_type_settings')
    .update({
      default_item_count: defaultItemCount,
      confirm_answer: confirmAnswer,
      description: input.description.trim() || null,
    })
    .eq('type', type)
    .select('type,confirm_answer,default_item_count,description')
    .single()

  if (error) throw error
  return { ...data, type: data.type as AdminRoundType } as AdminRoundSetting
}


export interface AdminWarmupQuestion {
  id: string
  question: string
  answer: string
  category: string | null
  difficulty: 1
  active: boolean
  created_at: string
}

export interface AdminWarmupQuestionInput {
  question: string
  answer: string
  category: string
  active: boolean
}

function normalizeWarmupInput(input: AdminWarmupQuestionInput) {
  const question = input.question.trim()
  const answer = input.answer.trim()
  if (!question || !answer) throw new Error('Pergunta e resposta correta são obrigatórias.')
  return { question, answer, category: input.category.trim() || null, difficulty: 1, active: input.active }
}

export async function listAdminWarmupQuestions(): Promise<AdminWarmupQuestion[]> {
  const { data, error } = await supabase.from('warmup_questions').select('*').order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as AdminWarmupQuestion[]
}

export async function createAdminWarmupQuestion(input: AdminWarmupQuestionInput): Promise<AdminWarmupQuestion> {
  const { data, error } = await supabase.from('warmup_questions').insert(normalizeWarmupInput(input)).select('*').single()
  if (error) throw new Error(error.message)
  return data as AdminWarmupQuestion
}

export async function updateAdminWarmupQuestion(id: string, input: AdminWarmupQuestionInput): Promise<AdminWarmupQuestion> {
  const { data, error } = await supabase.from('warmup_questions').update(normalizeWarmupInput(input)).eq('id', id).select('*').single()
  if (error) throw new Error(error.message)
  return data as AdminWarmupQuestion
}

export async function duplicateAdminWarmupQuestion(q: AdminWarmupQuestion): Promise<AdminWarmupQuestion> {
  return createAdminWarmupQuestion({ question: q.question + ' (cópia)', answer: q.answer, category: q.category ?? '', active: false })
}

export async function setAdminWarmupQuestionActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('warmup_questions').update({ active }).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteAdminWarmupQuestion(id: string): Promise<void> {
  const { error } = await supabase.from('warmup_questions').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
