import { useCallback, useEffect, useMemo, useState } from 'react'
import { useGameSession } from '../../hooks/useGameSession'
import {
  createAnagramRound,
  createImageRound,
  createMultipleChoiceRound,
  createSpeedRound,
  createWarmupRound,
  finishAnagramRound,
  finishGame,
  finishImageRound,
  finishMultipleChoiceRound,
  finishSpeedRound,
  getCurrentAnagramItem,
  getCurrentImageItem,
  getCurrentMultipleChoiceItem,
  getCurrentWarmupQuestion,
  getItemAnswers,
  getRound,
  getRoundPoints,
  getSpeedRemainingSeconds,
  getSpeedResultStage,
  getSpeedResults,
  nextAnagramItem,
  nextImageItem,
  nextMultipleChoiceItem,
  nextWarmupQuestion,
  resolveAnagramAnswer,
  resolveImageAnswer,
  resolveWarmupAnswer,
  setSpeedResultStage,
  startGame,
  validateMultipleChoiceItem,
  type CurrentAnagramItem,
  type CurrentImageItem,
  type CurrentMultipleChoiceItem,
  type SpeedPlayerResult,
  type RoundPoint,
  type WarmupQuestion,
} from '../../lib/games'
import type { PlayerAnswer, Round } from '../../types/game'
import { ErrorBox, FinalRanking, PositionBoard, RoundIntro, RoundPoints } from './shared'

interface HostViewProps {
  gameCode: string
}

type HostContent = {
  warmup: WarmupQuestion | null
  image: CurrentImageItem | null
  multiple: CurrentMultipleChoiceItem | null
  anagram: CurrentAnagramItem | null
  round: Round | null
  answers: PlayerAnswer[]
  speedResults: SpeedPlayerResult[]
  speedRemaining: number
  speedResultStage: number
  roundPoints: RoundPoint[]
}

const emptyContent: HostContent = {
  warmup: null,
  image: null,
  multiple: null,
  anagram: null,
  round: null,
  answers: [],
  speedResults: [],
  speedRemaining: 60,
  speedResultStage: 0,
  roundPoints: [],
}

export function HostView({ gameCode }: HostViewProps) {
  const session = useGameSession(gameCode, 900)
  const { game, players, isHost, reload } = session
  const [content, setContent] = useState<HostContent>(emptyContent)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [, forceClock] = useState(0)

  const loadContent = useCallback(async () => {
    if (!game) return
    try {
      const next: HostContent = { ...emptyContent }
      if (game.status === 'warming_up') {
        next.warmup = await getCurrentWarmupQuestion(game.id)
        next.round = await getRound(game.id, 0)
      } else if (game.status === 'playing') {
        next.round = await getRound(game.id, game.current_round)
        if (game.current_item === 0 && game.current_round > 1) {
          next.roundPoints = await getRoundPoints(game.id, game.current_round - 1)
        }
        if (game.current_round === 1 && game.current_item > 0) {
          next.image = await getCurrentImageItem(game.id)
        } else if ((game.current_round === 2 || game.current_round === 4) && game.current_item > 0) {
          next.multiple = await getCurrentMultipleChoiceItem(game.id, game.current_round)
          if (next.multiple) next.answers = await getItemAnswers(next.multiple.roundItemId)
        } else if (game.current_round === 3 && game.current_item > 0) {
          next.anagram = await getCurrentAnagramItem(game.id)
        } else if (game.current_round === 5) {
          const [results, remaining, resultStage] = await Promise.all([
            getSpeedResults(game.id),
            getSpeedRemainingSeconds(game.id),
            getSpeedResultStage(game.id),
          ])
          next.speedResults = results
          next.speedRemaining = Math.max(0, Math.min(60, remaining))
          next.speedResultStage = resultStage
        }
      } else if (game.status === 'final_round' || game.status === 'finished') {
        next.speedResults = await getSpeedResults(game.id)
        next.speedRemaining = 0
        next.roundPoints = await getRoundPoints(game.id, 5)
      }
      setContent(next)
    } catch (err) {
      console.error(err)
      setActionError(err instanceof Error ? err.message : 'Não foi possível carregar o estado da rodada.')
    }
  }, [game])

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined

    const poll = async () => {
      await loadContent()
      if (!cancelled) timer = window.setTimeout(() => void poll(), 900)
    }

    void poll()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [loadContent])

  useEffect(() => {
    const timer = window.setInterval(() => forceClock((x) => x + 1), 500)
    return () => window.clearInterval(timer)
  }, [])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
      await reload()
      await loadContent()
      setActionError(null)
    } catch (err) {
      console.error(err)
      const message = err && typeof err === 'object' && 'message' in err ? String(err.message) : 'Não foi possível concluir a ação.'
      setActionError(message)
    } finally {
      setBusy(false)
    }
  }

  const selectedWarmup = content.warmup?.selectedPlayerId
    ? players.find((p) => p.id === content.warmup?.selectedPlayerId)
    : null
  const selectedImage = content.image?.selectedPlayerId
    ? players.find((p) => p.id === content.image?.selectedPlayerId)
    : null
  const selectedAnagram = content.anagram?.selectedPlayerId
    ? players.find((p) => p.id === content.anagram?.selectedPlayerId)
    : null

  const confirmedCount = content.answers.filter((a) => a.status === 'confirmed' || a.status === 'correct' || a.status === 'incorrect').length
  const speedRemaining = content.speedRemaining

  const title = useMemo(() => {
    if (!game) return 'Carregando'
    if (game.status === 'waiting') return 'Lobby'
    if (game.status === 'warming_up') return 'Aquecimento'
    if (game.status === 'final_round' || game.status === 'finished') return 'Resultado final'
    return `Rodada ${game.current_round}`
  }, [game])

  if (session.loading && !game) return <Shell title="Carregando"><p>Carregando partida...</p></Shell>
  if (session.error && !game) return <Shell title="Erro"><ErrorBox message={session.error} /></Shell>
  if (!game) return <Shell title="Partida"><p>Partida não encontrada.</p></Shell>
  if (!isHost) {
    return <Shell title="Acesso do host"><p>Este navegador não é o host desta partida.</p><p>Crie a partida neste navegador ou volte para a tela inicial.</p></Shell>
  }

  return (
    <Shell title={title} code={game.code}>
      <div className="host-toolbar">
        <button className="secondary-button" onClick={() => window.open(`/screen/${game.code}`, '_blank')}>Abrir tela principal</button>
      </div>

      {game.status === 'waiting' && (
        <>
          <p>{players.length} / {game.player_limit} jogadores</p>
          <div className="session-summary">
            <strong>Conteúdo da sessão</strong>
            <p>{game.content_categories?.length ? game.content_categories.join(' · ') : 'Todas as categorias'}</p>
            <p>Dificuldade: {game.content_difficulty_min == null && game.content_difficulty_max == null
              ? 'mista (1–5)'
              : `${game.content_difficulty_min ?? 1}–${game.content_difficulty_max ?? 5}`} · Aquecimento sempre nível 1</p>
          </div>
          <PlayerList players={players} />
          <button className="primary-button" disabled={busy || players.length < 2} onClick={() => run(() => startGame(game.id))}>
            Iniciar partida
          </button>
        </>
      )}

      {game.status === 'warming_up' && (
        <>
          {content.warmup ? (
            <div className="round-panel">
              <p className="eyebrow">Pergunta {content.warmup.sequence} / {content.warmup.totalItems}</p>
              <h3>{content.warmup.question}</h3>
              {!selectedWarmup && <p>Aguardando alguém apertar...</p>}
              {selectedWarmup && (
                <>
                  <p><strong>{selectedWarmup.name}</strong> responde.</p>
                  <div className="button-row">
                    <button className="success-button" disabled={busy} onClick={() => run(() => resolveWarmupAnswer(content.warmup!.roundItemId, true))}>ACERTOU</button>
                    <button className="danger-button" disabled={busy} onClick={() => run(() => resolveWarmupAnswer(content.warmup!.roundItemId, false))}>ERROU</button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {game.current_item === 0 && <RoundIntro roundNumber={0} />}
              <button className="primary-button" disabled={busy} onClick={() => run(() => game.current_item === 0 ? createWarmupRound(game.id) : nextWarmupQuestion(game.id))}>
                {game.current_item === 0 ? 'Apresentar primeira pergunta' : 'Apresentar próxima pergunta'}
              </button>
            </>
          )}
          <PositionBoard players={players} />
        </>
      )}

      {game.status === 'playing' && game.current_round === 1 && (
        <>
          {game.current_item === 0 && <RoundIntro roundNumber={1} />}
        <SingleRoundHost
          label="Rodada 1 — Imagens"
          itemLabel="Imagem"
          currentItem={content.image}
          selectedPlayer={selectedImage?.name ?? null}
          answer={content.image?.answer ?? null}
          busy={busy}
          onStart={() => run(() => createImageRound(game.id))}
          onCorrect={() => run(() => resolveImageAnswer(content.image!.roundItemId, true))}
          onWrong={() => run(() => resolveImageAnswer(content.image!.roundItemId, false))}
          onNext={() => run(() => nextImageItem(game.id))}
          onFinish={() => run(() => finishImageRound(game.id))}
          total={content.round?.item_count ?? content.image?.totalItems ?? 5}
          current={game.current_item}
        />
        </>
      )}

      {game.status === 'playing' && (game.current_round === 2 || game.current_round === 4) && (
        <>
          {game.current_item === 0 ? (
            <>
              <RoundPoints players={players} points={content.roundPoints} roundNumber={game.current_round - 1} />
              <RoundIntro roundNumber={game.current_round} />
              <button className="primary-button" disabled={busy} onClick={() => run(() => createMultipleChoiceRound(game.id, game.current_round))}>
                Iniciar Rodada {game.current_round}
              </button>
            </>
          ) : content.multiple ? (
            <div className="round-panel">
              <p className="eyebrow">Pergunta {content.multiple.sequence} / {content.multiple.totalItems}</p>
              <h3>{content.multiple.question}</h3>
              <ul className="answer-key">
                <li>A — {content.multiple.answerA}</li>
                <li>B — {content.multiple.answerB}</li>
                <li>C — {content.multiple.answerC}</li>
              </ul>
              <p>Resposta correta: <strong>{content.multiple.correctAnswer}</strong></p>
              {content.multiple.status === 'active' ? (
                <>
                  <p>{confirmedCount} / {players.length} respostas confirmadas</p>
                  <button className="primary-button" disabled={busy || confirmedCount < players.length} onClick={() => run(() => validateMultipleChoiceItem(content.multiple!.roundItemId))}>
                    Validar respostas
                  </button>
                </>
              ) : (
                <div className="button-row">
                  {content.multiple.sequence >= content.multiple.totalItems ? (
                    <button className="primary-button" disabled={busy} onClick={() => run(() => finishMultipleChoiceRound(game.id, game.current_round))}>Encerrar Rodada {game.current_round}</button>
                  ) : (
                    <button className="primary-button" disabled={busy} onClick={() => run(() => nextMultipleChoiceItem(game.id, game.current_round))}>Próxima pergunta</button>
                  )}
                </div>
              )}
            </div>
          ) : <p>Carregando pergunta...</p>}
        </>
      )}

      {game.status === 'playing' && game.current_round === 3 && (
        <>
          {game.current_item === 0 && <><RoundPoints players={players} points={content.roundPoints} roundNumber={2} /><RoundIntro roundNumber={3} /></>}
        <SingleRoundHost
          label="Rodada 3 — Anagramas"
          itemLabel="Anagrama"
          currentItem={content.anagram}
          selectedPlayer={selectedAnagram?.name ?? null}
          answer={content.anagram?.answer ?? null}
          busy={busy}
          onStart={() => run(() => createAnagramRound(game.id))}
          onCorrect={() => run(() => resolveAnagramAnswer(content.anagram!.roundItemId, true))}
          onWrong={() => run(() => resolveAnagramAnswer(content.anagram!.roundItemId, false))}
          onNext={() => run(() => nextAnagramItem(game.id))}
          onFinish={() => run(() => finishAnagramRound(game.id))}
          total={content.round?.item_count ?? content.anagram?.totalItems ?? 10}
          current={game.current_item}
        />
        </>
      )}

      {game.status === 'playing' && game.current_round === 5 && (
        <>
          {game.current_item === 0 ? (
            <>
              <RoundPoints players={players} points={content.roundPoints} roundNumber={4} />
              <RoundIntro roundNumber={5} />
              <button className="primary-button" disabled={busy} onClick={() => run(() => createSpeedRound(game.id))}>Iniciar Rodada 5 — 60 segundos</button>
            </>
          ) : (
            <div className="round-panel">
              <div className="timer">{speedRemaining}s</div>
              <h3>Rodada 5 — 60 segundos</h3>
              {speedRemaining > 0 ? (
                <p>Rodada em andamento. Os resultados permanecem ocultos.</p>
              ) : content.speedResultStage === 0 ? (
                <button className="primary-button" disabled={busy} onClick={() => run(() => setSpeedResultStage(game.id, 1))}>
                  Mostrar quantidade respondida
                </button>
              ) : content.speedResultStage === 1 ? (
                <>
                  <p>A quantidade respondida está sendo exibida na tela principal.</p>
                  <button className="primary-button" disabled={busy} onClick={() => run(() => setSpeedResultStage(game.id, 2))}>
                    Mostrar acertos
                  </button>
                </>
              ) : (
                <>
                  <p>Quantidade respondida e acertos estão sendo exibidos na tela principal.</p>
                  <button className="primary-button" disabled={busy} onClick={() => run(() => finishSpeedRound(game.id))}>
                    Encerrar Rodada 5
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}

      {(game.status === 'final_round' || game.status === 'finished') && (
        <>
          <RoundPoints players={players} points={content.roundPoints} roundNumber={5} />
          <FinalRanking players={players} />
          {game.status === 'final_round' && (
            <button className="primary-button" disabled={busy} onClick={() => run(() => finishGame(game.id))}>Finalizar jogo</button>
          )}
        </>
      )}

      {game.status !== 'waiting' && game.status !== 'final_round' && game.status !== 'finished' && game.current_round > 0 && (
        <PositionBoard players={players} />
      )}
      <ErrorBox message={actionError ?? session.error} />
    </Shell>
  )
}

function Shell({ title, code, children }: { title: string; code?: string; children: React.ReactNode }) {
  return (
    <main className="app game-page">
      <section className="game-card wide-card">
        <div className="brand">BALO GAMES</div>
        <h1>Quem Sabe, Sobe</h1>
        <h2>{title}</h2>
        {code && <p className="code-inline">Partida <strong>{code}</strong></p>}
        {children}
      </section>
    </main>
  )
}

function PlayerList({ players }: { players: { id: string; name: string }[] }) {
  return <div className="simple-list">{players.map((p) => <div key={p.id}>{p.name}</div>)}</div>
}

function SingleRoundHost({
  label,
  itemLabel,
  currentItem,
  selectedPlayer,
  answer,
  busy,
  onStart,
  onCorrect,
  onWrong,
  onNext,
  onFinish,
  total,
  current,
}: {
  label: string
  itemLabel: string
  currentItem: CurrentImageItem | CurrentAnagramItem | null
  selectedPlayer: string | null
  answer: string | null
  busy: boolean
  onStart: () => void
  onCorrect: () => void
  onWrong: () => void
  onNext: () => void
  onFinish: () => void
  total: number
  current: number
}) {
  return (
    <>
      <h3>{label}</h3>
      {current === 0 ? (
        <button className="primary-button" disabled={busy} onClick={onStart}>Iniciar rodada</button>
      ) : currentItem ? (
        <div className="round-panel">
          <p className="eyebrow">{itemLabel} {currentItem.sequence} / {currentItem.totalItems}</p>
          {answer && <p>Resposta: <strong>{answer}</strong></p>}
          {currentItem.status === 'active' && <p>Aguardando alguém apertar...</p>}
          {currentItem.status === 'player_answering' && selectedPlayer && (
            <>
              <p><strong>{selectedPlayer}</strong> está respondendo.</p>
              <div className="button-row">
                <button className="success-button" disabled={busy} onClick={onCorrect}>ACERTOU</button>
                <button className="danger-button" disabled={busy} onClick={onWrong}>ERROU</button>
              </div>
            </>
          )}
          {currentItem.status === 'result' && (
            currentItem.sequence >= total
              ? <button className="primary-button" disabled={busy} onClick={onFinish}>Encerrar rodada</button>
              : <button className="primary-button" disabled={busy} onClick={onNext}>Próximo item</button>
          )}
        </div>
      ) : (
        current >= total
          ? <button className="primary-button" disabled={busy} onClick={onFinish}>Encerrar rodada</button>
          : <button className="primary-button" disabled={busy} onClick={onNext}>Próximo item</button>
      )}
    </>
  )
}
