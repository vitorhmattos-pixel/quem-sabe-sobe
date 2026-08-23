import { useCallback, useEffect, useState } from 'react'
import {
  getCurrentPlayer,
  getGameByCode,
  getGamePlayers,
  isCurrentUserHost,
} from '../lib/games'
import type { Game, Player } from '../types/game'

export function useGameSession(gameCode: string, intervalMs = 1000) {
  const [game, setGame] = useState<Game | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [player, setPlayer] = useState<Player | null>(null)
  const [isHost, setIsHost] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const currentGame = await getGameByCode(gameCode)
      const [currentPlayers, currentPlayer, host] = await Promise.all([
        getGamePlayers(currentGame.id),
        getCurrentPlayer(currentGame.id),
        isCurrentUserHost(currentGame),
      ])
      setGame(currentGame)
      setPlayers(currentPlayers)
      setPlayer(currentPlayer)
      setIsHost(host)
      setError(null)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a partida.')
    } finally {
      setLoading(false)
    }
  }, [gameCode])

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined

    const poll = async () => {
      await reload()
      if (!cancelled) {
        timer = window.setTimeout(() => void poll(), intervalMs)
      }
    }

    void poll()

    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [reload, intervalMs])

  return { game, players, player, isHost, loading, error, reload }
}
