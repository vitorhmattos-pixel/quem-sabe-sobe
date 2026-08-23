import { useCallback, useEffect, useState } from 'react'
import { useGameSession } from '../../hooks/useGameSession'
import {
  claimAnagramAnswer,
  claimImageAnswer,
  claimWarmupAnswer,
  confirmMultipleChoiceAnswer,
  getCurrentAnagramItem,
  getCurrentImageItem,
  getCurrentMultipleChoiceItem,
  getCurrentWarmupQuestion,
  getMyAnswer,
  getRoundPoints,
  getSpeedState,
  saveMultipleChoiceAnswer,
  submitSpeedAnswer,
  type CurrentAnagramItem,
  type CurrentImageItem,
  type CurrentMultipleChoiceItem,
  type MultipleChoiceOption,
  type SpeedState,
  type RoundPoint,
  type WarmupQuestion,
} from '../../lib/games'
import type { PlayerAnswer } from '../../types/game'
import { ErrorBox, FinalRanking, PositionBoard, RoundIntro, RoundPoints } from './shared'

interface PlayerViewProps {
  gameCode: string
}

export function PlayerView({ gameCode }: PlayerViewProps) {
  const session = useGameSession(gameCode, 500)
  const { game, players, player, reload } = session
  const [warmup, setWarmup] = useState<WarmupQuestion | null>(null)
  const [image, setImage] = useState<CurrentImageItem | null>(null)
  const [multiple, setMultiple] = useState<CurrentMultipleChoiceItem | null>(null)
  const [anagram, setAnagram] = useState<CurrentAnagramItem | null>(null)
  const [myAnswer, setMyAnswer] = useState<PlayerAnswer | null>(null)
  const [speed, setSpeed] = useState<SpeedState | null>(null)
  const [selected, setSelected] = useState<MultipleChoiceOption | null>(null)
  const [roundPoints, setRoundPoints] = useState<RoundPoint[]>([])
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [, tick] = useState(0)

  const loadContent = useCallback(async () => {
    if (!game || !player) return
    try {
      let nextWarmup: WarmupQuestion | null = null
      let nextImage: CurrentImageItem | null = null
      let nextMultiple: CurrentMultipleChoiceItem | null = null
      let nextAnagram: CurrentAnagramItem | null = null
      let nextSpeed: SpeedState | null = null
      let nextMyAnswer: PlayerAnswer | null = null
      let nextSelected: MultipleChoiceOption | null = null
      let nextRoundPoints: RoundPoint[] = []

      if (game.status === 'playing' && game.current_item === 0 && game.current_round > 1) {
        nextRoundPoints = await getRoundPoints(game.id, game.current_round - 1)
      } else if (game.status === 'final_round' || game.status === 'finished') {
        nextRoundPoints = await getRoundPoints(game.id, 5)
      }

      if (game.status === 'warming_up') {
        nextWarmup = await getCurrentWarmupQuestion(game.id)
      } else if (game.status === 'playing' && game.current_round === 1 && game.current_item > 0) {
        nextImage = await getCurrentImageItem(game.id)
      } else if (game.status === 'playing' && (game.current_round === 2 || game.current_round === 4) && game.current_item > 0) {
        nextMultiple = await getCurrentMultipleChoiceItem(game.id, game.current_round)
        if (nextMultiple) {
          nextMyAnswer = await getMyAnswer(nextMultiple.roundItemId, player.id)
          nextSelected = (nextMyAnswer?.selected_answer as MultipleChoiceOption | null) ?? null
        }
      } else if (game.status === 'playing' && game.current_round === 3 && game.current_item > 0) {
        nextAnagram = await getCurrentAnagramItem(game.id)
      } else if (game.status === 'playing' && game.current_round === 5 && game.current_item > 0) {
        nextSpeed = await getSpeedState(game.id, player.id)
      }

      setWarmup(nextWarmup)
      setImage(nextImage)
      setMultiple(nextMultiple)
      setAnagram(nextAnagram)
      setSpeed(nextSpeed)
      setMyAnswer(nextMyAnswer)
      setSelected(nextSelected)
      setRoundPoints(nextRoundPoints)
      setActionError(null)
    } catch (err) {
      console.error(err)
      setActionError(err instanceof Error ? err.message : 'Não foi possível carregar a rodada.')
    }
  }, [game?.id, game?.status, game?.current_round, game?.current_item, player?.id])

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined

    const poll = async () => {
      await loadContent()
      if (!cancelled) timer = window.setTimeout(() => void poll(), 400)
    }

    void poll()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [loadContent])

  useEffect(() => {
    const timer = window.setInterval(() => tick((x) => x + 1), 500)
    return () => window.clearInterval(timer)
  }, [])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
      await reload()
      await loadContent()
    } catch (err) {
      console.error(err)
      setActionError(err instanceof Error ? err.message : 'Não foi possível concluir a ação.')
    } finally {
      setBusy(false)
    }
  }

  async function choose(option: MultipleChoiceOption) {
    if (!multiple || myAnswer?.status === 'confirmed' || myAnswer?.status === 'correct' || myAnswer?.status === 'incorrect') return
    setSelected(option)
    await run(async () => {
      await saveMultipleChoiceAnswer(multiple.roundItemId, option)
      if (!multiple.confirmAnswer) await confirmMultipleChoiceAnswer(multiple.roundItemId)
    })
  }

  async function speedAnswer(option: MultipleChoiceOption) {
    if (!speed?.item) return
    await run(() => submitSpeedAnswer(speed.item!.roundItemId, option))
  }

  if (session.loading && !game) return <PlayerShell><p>Carregando partida...</p></PlayerShell>
  if (session.error && !game) return <PlayerShell><ErrorBox message={session.error} /></PlayerShell>
  if (!game) return <PlayerShell><p>Partida não encontrada.</p></PlayerShell>
  if (!player) {
    return (
      <PlayerShell>
        <h2>Você ainda não entrou nesta partida</h2>
        <p>Abra a tela inicial neste navegador, informe o código <strong>{game.code}</strong> e entre com seu nome.</p>
        <a className="button-link" href="/">Ir para entrada</a>
      </PlayerShell>
    )
  }

  const warmupSelected = warmup?.selectedPlayerId ? players.find((p) => p.id === warmup.selectedPlayerId) : null
  const imageSelected = image?.selectedPlayerId ? players.find((p) => p.id === image.selectedPlayerId) : null
  const anagramSelected = anagram?.selectedPlayerId ? players.find((p) => p.id === anagram.selectedPlayerId) : null
  const locked = myAnswer && ['confirmed', 'correct', 'incorrect'].includes(myAnswer.status)

  return (
    <PlayerShell playerName={player.name}>
      {game.status === 'waiting' && <><h2>Lobby</h2><p>Aguardando o host iniciar a partida.</p><PositionBoard players={players} compact /></>}

      {game.status === 'warming_up' && (
        <>
          <h2>Aquecimento</h2>
          {player.position != null ? (
            <p>Você ficou na posição <strong>{player.position}</strong>. Aguarde os demais.</p>
          ) : warmup ? (
            <>
              <h3>{warmup.question}</h3>
              {!warmup.selectedPlayerId && <button className="buzzer-button" disabled={busy} onClick={() => run(() => claimWarmupAnswer(warmup.roundItemId))}>QUERO RESPONDER</button>}
              {warmup.selectedPlayerId === player.id && <div className="callout"><strong>É a sua vez!</strong><span>Responda em voz alta para o host.</span></div>}
              {warmupSelected && warmup.selectedPlayerId !== player.id && <p>{warmupSelected.name} vai responder.</p>}
            </>
          ) : game.current_item === 0 ? <RoundIntro roundNumber={0} /> : <p>Aguardando a próxima pergunta...</p>}
        </>
      )}

      {game.status === 'playing' && game.current_round === 1 && (
        <>
          <h2>Rodada 1 — Imagens</h2>
          {game.current_item === 0 ? <RoundIntro roundNumber={1} /> : image ? (
            <>
              <p>Imagem {image.sequence} / {image.totalItems}</p>
              {image.status === 'active' && !image.selectedPlayerId && <button className="buzzer-button" disabled={busy} onClick={() => run(() => claimImageAnswer(image.roundItemId))}>QUERO RESPONDER</button>}
              {image.selectedPlayerId === player.id && image.status === 'player_answering' && <div className="callout"><strong>É a sua vez!</strong><span>A imagem foi escondida. Responda em voz alta.</span></div>}
              {imageSelected && image.selectedPlayerId !== player.id && image.status === 'player_answering' && <p>{imageSelected.name} está respondendo.</p>}
              {image.status === 'result' && <p>Resposta: <strong>{image.answer}</strong></p>}
            </>
          ) : <p>Aguardando o próximo item...</p>}
        </>
      )}

      {game.status === 'playing' && (game.current_round === 2 || game.current_round === 4) && (
        <>
          <h2>Rodada {game.current_round} — Múltipla escolha</h2>
          {game.current_item === 0 ? <><RoundPoints players={players} points={roundPoints} roundNumber={game.current_round - 1} /><RoundIntro roundNumber={game.current_round} /></> : multiple ? (
            <>
              <p>Pergunta {multiple.sequence} / {multiple.totalItems}</p>
              <h3>{multiple.question}</h3>
              <div className="option-grid">
                {(['A', 'B', 'C'] as MultipleChoiceOption[]).map((option) => {
                  const text = option === 'A' ? multiple.answerA : option === 'B' ? multiple.answerB : multiple.answerC
                  return <button key={option} className={selected === option ? 'option-button selected' : 'option-button'} disabled={busy || Boolean(locked) || multiple.status === 'result'} onClick={() => void choose(option)}><strong>{option}</strong>{text}</button>
                })}
              </div>
              {multiple.status === 'active' && multiple.confirmAnswer && selected && !locked && <button className="primary-button" disabled={busy} onClick={() => run(() => confirmMultipleChoiceAnswer(multiple.roundItemId))}>Confirmar resposta</button>}
              {locked && multiple.status === 'active' && <p>Resposta confirmada. Aguardando os demais.</p>}
              {multiple.status === 'result' && <div className={myAnswer?.correct ? 'result-good' : 'result-bad'}>{myAnswer?.correct ? 'ACERTOU' : 'ERROU'} — resposta correta: {multiple.correctAnswer}</div>}
            </>
          ) : <p>Aguardando a próxima pergunta...</p>}
        </>
      )}

      {game.status === 'playing' && game.current_round === 3 && (
        <>
          <h2>Rodada 3 — Anagramas</h2>
          {game.current_item === 0 ? <><RoundPoints players={players} points={roundPoints} roundNumber={2} /><RoundIntro roundNumber={3} /></> : anagram ? (
            <>
              <p>Anagrama {anagram.sequence} / {anagram.totalItems}</p>
              <p className="player-screen-hint">Olhe para a tela principal.</p>
              {anagram.status === 'active' && !anagram.selectedPlayerId && <button className="buzzer-button" disabled={busy} onClick={() => run(() => claimAnagramAnswer(anagram.roundItemId))}>QUERO RESPONDER</button>}
              {anagram.selectedPlayerId === player.id && anagram.status === 'player_answering' && <div className="callout"><strong>É a sua vez!</strong><span>Responda em voz alta para o host.</span></div>}
              {anagramSelected && anagram.selectedPlayerId !== player.id && anagram.status === 'player_answering' && <p>{anagramSelected.name} está respondendo.</p>}
              {anagram.status === 'result' && <p>Resultado exibido na tela principal.</p>}
            </>
          ) : <p>Aguardando o próximo anagrama...</p>}
        </>
      )}

      {game.status === 'playing' && game.current_round === 5 && (
        <>
          <h2>Rodada 5 — 60 segundos</h2>
          {game.current_item === 0 ? <><RoundPoints players={players} points={roundPoints} roundNumber={4} /><RoundIntro roundNumber={5} /></> : speed ? (
            <>
              <div className="timer">{speed.remainingSeconds}s</div>
              {speed.remainingSeconds > 0 && speed.item ? (
                <>
                  <p>Pergunta {speed.item.sequence} / {speed.item.totalItems}</p>
                  <h3>{speed.item.question}</h3>
                  <div className="option-grid">
                    <button className="option-button" disabled={busy} onClick={() => void speedAnswer('A')}><strong>A</strong>{speed.item.answerA}</button>
                    <button className="option-button" disabled={busy} onClick={() => void speedAnswer('B')}><strong>B</strong>{speed.item.answerB}</button>
                    <button className="option-button" disabled={busy} onClick={() => void speedAnswer('C')}><strong>C</strong>{speed.item.answerC}</button>
                  </div>
                </>
              ) : speed.remainingSeconds > 0 && !speed.item ? (
                <div className="callout"><strong>Você respondeu todas as perguntas disponíveis!</strong><span>Aguarde o fim dos 60 segundos.</span></div>
              ) : <p>Tempo encerrado. Aguarde o resultado.</p>}
            </>
          ) : <p>Preparando rodada...</p>}
        </>
      )}

      {(game.status === 'final_round' || game.status === 'finished') && <><h2>Resultado final</h2><RoundPoints players={players} points={roundPoints} roundNumber={5} /><FinalRanking players={players} /></>}

      {game.status !== 'waiting' && game.status !== 'final_round' && game.status !== 'finished' && <PositionBoard players={players} compact />}
      <ErrorBox message={actionError ?? session.error} />
    </PlayerShell>
  )
}

function PlayerShell({ children, playerName }: { children: React.ReactNode; playerName?: string }) {
  return (
    <main className="app game-page">
      <section className="game-card player-card">
        <div className="brand">BALO GAMES</div>
        <h1>Quem Sabe, Sobe</h1>
        {playerName && <p className="player-name">{playerName}</p>}
        {children}
      </section>
    </main>
  )
}
