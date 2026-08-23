import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

let refreshPromise: Promise<Session> | null = null

async function refreshSession(): Promise<Session> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const { data, error } = await supabase.auth.refreshSession()

      if (error) {
        throw error
      }

      if (!data.session) {
        throw new Error('Não foi possível renovar a sessão.')
      }

      return data.session
    })().finally(() => {
      refreshPromise = null
    })
  }

  return refreshPromise
}

export async function ensureAnonymousAuth() {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession()

  if (sessionError) {
    throw sessionError
  }

  if (session) {
    const now = Math.floor(Date.now() / 1000)
    const expiresAt = session.expires_at ?? 0

    // Renova antes do vencimento para evitar que um polling ou clique use
    // um JWT que expire entre a leitura do estado e a chamada seguinte.
    if (expiresAt === 0 || expiresAt > now + 120) {
      return session
    }

    return refreshSession()
  }

  const { data, error } = await supabase.auth.signInAnonymously()

  if (error) {
    throw error
  }

  if (!data.session) {
    throw new Error('Não foi possível criar a sessão anônima.')
  }

  return data.session
}

export async function forceRefreshAuth() {
  return refreshSession()
}
