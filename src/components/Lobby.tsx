import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type LobbyPlayer = {
  id: string
  name: string
  position: number | null
  score: number
  connected: boolean
}

type LobbyProps = {
  gameId: string
  gameCode: string
  playerLimit: number
  isHost: boolean
}

export function Lobby({
  gameId,
  gameCode,
  playerLimit,
  isHost,
}: LobbyProps) {
  const [players, setPlayers] = useState<LobbyPlayer[]>([])
  const [error, setError] = useState<string | null>(null)

  async function loadPlayers() {
    const { data, error } = await supabase
      .from('players')
      .select('id, name, position, score, connected')
      .eq('game_id', gameId)
      .order('joined_at', { ascending: true })

    if (error) {
      console.error(error)
      setError('Não foi possível carregar os jogadores.')
      return
    }

    setPlayers(data ?? [])
  }

  useEffect(() => {
    loadPlayers()

    const channel = supabase
      .channel(`lobby-${gameId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'players',
          filter: `game_id=eq.${gameId}`,
        },
        () => {
          loadPlayers()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [gameId])

  return (
    <main>
      <h1>Quem Sabe, Sobe</h1>

      <h2>Lobby</h2>

      <p>Código da partida:</p>

      <strong>{gameCode}</strong>

      <p>
        Jogadores: {players.length} / {playerLimit}
      </p>

      {error && <p>{error}</p>}

      <section>
        {players.map((player) => (
          <div key={player.id}>
            <strong>{player.name}</strong>

            {player.connected && ' 🟢'}
          </div>
        ))}
      </section>

      {players.length < 2 && (
        <p>
          Aguardando pelo menos 2 jogadores...
        </p>
      )}

      {isHost && players.length >= 2 && (
        <button>
          Iniciar partida
        </button>
      )}
    </main>
  )
}