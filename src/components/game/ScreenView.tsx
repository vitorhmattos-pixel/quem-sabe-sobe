import { useCallback, useEffect, useState } from 'react'
import { useShowAudio, type Cue } from './showEffects'
import { QRCodeSVG } from 'qrcode.react'
import { useGameSession } from '../../hooks/useGameSession'
import {
  getCurrentAnagramItem,
  getCurrentImageItem,
  getCurrentMultipleChoiceItem,
  getCurrentWarmupQuestion,
  getWarmupResults,
  getItemAnswers,
  getRoundPoints,
  getSpeedRemainingSeconds,
  getSpeedResultStage,
  getSpeedReview,
  type SpeedReview,
  getSpeedResults,
  type CurrentAnagramItem,
  type CurrentImageItem,
  type CurrentMultipleChoiceItem,
  type SpeedPlayerResult,
  type RoundPoint,
  type WarmupQuestion,
  type WarmupResult,
} from '../../lib/games'
import type { PlayerAnswer } from '../../types/game'
import { AnagramReveal, ErrorBox, FinalRanking, ImageReveal, PositionBoard, confirmedPlayerIds, RoundIntro, RoundPoints, WarmupResultCard, WarmupSummary } from './shared'

interface ScreenViewProps {
  gameCode: string
}

export function ScreenView({ gameCode }: ScreenViewProps) {
  const session = useGameSession(gameCode, 400)
  const { game, players } = session
  const [warmup, setWarmup] = useState<WarmupQuestion | null>(null)
  const [warmupResults, setWarmupResults] = useState<WarmupResult[]>([])
  const [image, setImage] = useState<CurrentImageItem | null>(null)
  const [multiple, setMultiple] = useState<CurrentMultipleChoiceItem | null>(null)
  const [anagram, setAnagram] = useState<CurrentAnagramItem | null>(null)
  const [answers, setAnswers] = useState<PlayerAnswer[]>([])
  const [speedResults, setSpeedResults] = useState<SpeedPlayerResult[]>([])
  const [speedRemaining, setSpeedRemaining] = useState(60)
  const [review, setReview] = useState<SpeedReview | null>(null)
  const [speedResultStage, setSpeedResultStage] = useState(0)
  const [roundPoints, setRoundPoints] = useState<RoundPoint[]>([])
  const [error, setError] = useState<string | null>(null)
  const [, tick] = useState(0)

  const loadContent = useCallback(async () => {
    if (!game) return
    try {
      let nextWarmup: WarmupQuestion | null = null
      let nextWarmupResults: WarmupResult[] = []
      let nextImage: CurrentImageItem | null = null
      let nextMultiple: CurrentMultipleChoiceItem | null = null
      let nextAnagram: CurrentAnagramItem | null = null
      let nextAnswers: PlayerAnswer[] = []
      let nextSpeedResults: SpeedPlayerResult[] = []
      let nextSpeedRemaining = 60
      let nextSpeedResultStage = 0
      let nextReview: SpeedReview | null = null
      let nextRoundPoints: RoundPoint[] = []

      if (game.status === 'warming_up') {
        ;[nextWarmup, nextWarmupResults] = await Promise.all([
          getCurrentWarmupQuestion(game.id),
          getWarmupResults(game.id),
        ])
      } else if (game.status === 'playing') {
        if (game.current_round === 1 && game.current_item === 0) {
          nextWarmupResults = await getWarmupResults(game.id)
        }
        if (game.current_item === 0 && game.current_round > 1) {
          nextRoundPoints = await getRoundPoints(game.id, game.current_round - 1)
        }
        if (game.current_round === 1 && game.current_item > 0) {
          nextImage = await getCurrentImageItem(game.id)
        } else if ((game.current_round === 2 || game.current_round === 4) && game.current_item > 0) {
          nextMultiple = await getCurrentMultipleChoiceItem(game.id, game.current_round)
          if (nextMultiple) nextAnswers = await getItemAnswers(nextMultiple.roundItemId)
        } else if (game.current_round === 3 && game.current_item > 0) {
          nextAnagram = await getCurrentAnagramItem(game.id)
        } else if (game.current_round === 5) {
          const [results, remaining, resultStage] = await Promise.all([
            getSpeedResults(game.id),
            getSpeedRemainingSeconds(game.id),
            getSpeedResultStage(game.id),
          ])
          nextSpeedResults = results
          nextSpeedRemaining = Math.max(0, Math.min(60, remaining))
          nextSpeedResultStage = resultStage
          if (remaining <= 0) nextReview = await getSpeedReview(game.id)
        }
      } else if (game.status === 'final_round' || game.status === 'finished') {
        nextSpeedResults = await getSpeedResults(game.id)
        nextSpeedRemaining = 0
        nextRoundPoints = await getRoundPoints(game.id, 5)
      }

      setWarmup(nextWarmup)
      setWarmupResults(nextWarmupResults)
      setImage(nextImage)
      setMultiple(nextMultiple)
      setAnagram(nextAnagram)
      setAnswers(nextAnswers)
      setSpeedResults(nextSpeedResults)
      setSpeedRemaining(nextSpeedRemaining)
      setSpeedResultStage(nextReview?.stage ?? nextSpeedResultStage)
      setReview(nextReview)
      setRoundPoints(nextRoundPoints)
      setError(null)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a tela principal.')
    }
  }, [game?.id, game?.status, game?.current_round, game?.current_item])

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

  const round = game?.current_round ?? 0
  const item = game?.current_item ?? 0
  const current = round === 1 ? image : round === 3 ? anagram : multiple
  const count = multiple?.status === 'active' && multiple.sequence === item ? confirmedPlayerIds(answers, multiple.roundItemId).size : 0
  let cue: Cue = 'question'
  let event = ''
  const prefix = `${game?.id}:${game?.status}:${round}:${item}`
  if (game?.status === 'finished' || game?.status === 'final_round') { cue = 'win'; event = `${game.id}:win` }
  else if (game?.status === 'playing' || game?.status === 'warming_up') {
    if (item === 0) { cue = 'intro'; event = prefix }
    else if (round === 5 && game.status === 'playing') {
      if (speedRemaining > 0) { cue = speedRemaining <= 10 ? 'tick' : 'question'; event = `${prefix}:${speedRemaining <= 10 ? speedRemaining : 'running'}` }
      else { cue = speedResultStage === 0 ? 'end' : speedResultStage >= 2 ? 'points' : review?.revealed ? 'reveal' : 'question'; event = `${prefix}:${speedResultStage}:${review?.index ?? 0}:${review?.revealed ?? false}` }
    } else if (game.status === 'warming_up') {
      cue = warmup ? 'question' : warmupResults.length ? (warmupResults.at(-1)?.correct ? 'correct' : 'wrong') : 'question'
      event = warmup || warmupResults.length ? `${prefix}:${warmup?.roundItemId ?? 'result'}:${warmupResults.length}` : ''
    } else if (current?.sequence === item) {
      cue = current.status === 'result' ? (round === 1 || round === 3 ? ((round === 1 ? image?.resultCorrect : anagram?.resultCorrect) === true ? 'correct' : (round === 1 ? image?.resultCorrect : anagram?.resultCorrect) === false ? 'wrong' : 'reveal') : 'reveal') : count ? 'confirm' : 'question'
      event = `${prefix}:${current.roundItemId}:${current.status}:${count}`
    }
  }
  const musicMode = !game || game.status === 'cancelled' ? 'off' : game.status === 'waiting' ? 'lobby' : game.status === 'finished' || game.status === 'final_round' ? 'win' : round === 5 && item > 0 ? (speedRemaining > 0 ? 'speed' : 'review') : 'play'
  const audio = useShowAudio(event, cue, musicMode)
  const visualKey = `${game?.id}:${game?.status === "finished" || game?.status === "final_round" ? "celebration" : game?.status}:${round}:${item}`

  if (session.loading && !game) return <ScreenShell><p>Carregando partida...</p></ScreenShell>
  if (session.error && !game) return <ScreenShell><ErrorBox message={session.error} /></ScreenShell>
  if (!game) return <ScreenShell><p>Partida não encontrada.</p></ScreenShell>

  const warmupSelected = warmup?.selectedPlayerId ? players.find((p) => p.id === warmup.selectedPlayerId) : null
  const imageSelected = image?.selectedPlayerId ? players.find((p) => p.id === image.selectedPlayerId) : null
  const anagramSelected = anagram?.selectedPlayerId ? players.find((p) => p.id === anagram.selectedPlayerId) : null
  const confirmed = answers.filter((a) => ['confirmed', 'correct', 'incorrect'].includes(a.status)).length

  return (
    <ScreenShell audio={audio}>
      <div className="show-stage" key={visualKey}>
      {(game.status === 'playing' || game.status === 'warming_up') && item === 0 && <div className="show-round-title"><span>{round === 0 ? 'AQUECIMENTO' : `RODADA ${round}`}</span><strong>{['Prepare-se!', 'Imagens', 'Múltipla escolha', 'Anagramas', 'Perguntas', 'Prova final'][round]}</strong></div>}
      {game.status === 'waiting' && (
        <div className="screen-center">
          <p className="eyebrow">Entre na partida</p>
          <div className="screen-code">{game.code}</div>
          <div className="join-qr">
            <QRCodeSVG
              value={`${window.location.origin}/?join=${game.code}`}
              size={176}
              bgColor="#ffffff"
              fgColor="#0b0a13"
              level="M"
              marginSize={2}
            />
          </div>
          <p className="join-qr-caption">Aponte a câmera para entrar e informar seu nome.</p>
          {['localhost', '127.0.0.1'].includes(window.location.hostname) && (
            <p className="join-qr-warning">Para usar o QR Code no celular, abra esta tela pelo IP do computador na rede local.</p>
          )}
          <p>{players.length} / {game.player_limit} jogadores</p>
        </div>
      )}

      {game.status === 'warming_up' && (
        <div className="screen-center">
          <p className="eyebrow">Aquecimento</p>
          {warmup ? (
            <>
              <h2 className="screen-question">{warmup.question}</h2>
              {warmupSelected && <div className="selected-player">{warmupSelected.name} responde!</div>}
            </>
          ) : game.current_item === 0 ? (
            <RoundIntro roundNumber={0} />
          ) : warmupResults.length > 0 ? (
            (() => {
              const latest = warmupResults[warmupResults.length - 1]
              const resultPlayer = players.find((player) => player.id === latest.playerId)
              return resultPlayer ? (
                <WarmupResultCard
                  playerName={resultPlayer.name}
                  correct={latest.correct}
                  position={latest.position}
                />
              ) : null
            })()
          ) : (
            <h2>Aguardando a próxima pergunta...</h2>
          )}
        </div>
      )}

      {game.status === 'playing' && game.current_round === 1 && (
        <div className="screen-center">
          <p className="eyebrow">Rodada 1 — Imagens {image ? `• ${image.sequence}/${image.totalItems}` : ''}</p>
          {image ? (
            <>
              {image.status !== 'player_answering' && (
                <ImageReveal
                  itemId={image.roundItemId}
                  imageUrl={image.imageUrl}
                  presentedAt={image.presentedAt}
                  revealed={image.status === 'result'}
                />
              )}
              {imageSelected && image.status === 'player_answering' && (
                <div className="selected-player">{imageSelected.name} responde!</div>
              )}
              {image.status === 'result' && <div className="answer-reveal">{image.answer}</div>}
            </>
          ) : game.current_item === 0 ? <><WarmupSummary players={players} results={warmupResults} /><RoundIntro roundNumber={1} /></> : <h2>Aguardando o próximo item...</h2>}
        </div>
      )}

      {game.status === 'playing' && (game.current_round === 2 || game.current_round === 4) && (
        <div className="screen-center">
          <p className="eyebrow">Rodada {game.current_round} — Múltipla escolha {multiple ? `• ${multiple.sequence}/${multiple.totalItems}` : ''}</p>
          {multiple ? (
            <>
              <h2 className="screen-question">{multiple.question}</h2>
              <div className="screen-options">
                <div><strong>A</strong>{multiple.answerA}</div>
                <div><strong>B</strong>{multiple.answerB}</div>
                <div><strong>C</strong>{multiple.answerC}</div>
              </div>
              {multiple.status === 'active' && <p>{confirmed} / {players.length} respostas confirmadas</p>}
              {multiple.status === 'result' && (
                <>
                  <div className="answer-reveal">Resposta: {multiple.correctAnswer}</div>
                  <div className="multiple-results">
                    {[...players]
                      .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
                      .map((player) => {
                        const playerAnswer = answers.find((answer) => answer.player_id === player.id)
                        const isCorrect = playerAnswer?.correct === true || playerAnswer?.status === 'correct'
                        const isIncorrect = playerAnswer?.correct === false || playerAnswer?.status === 'incorrect'

                        return (
                          <div
                            key={player.id}
                            className={`multiple-result ${isCorrect ? 'is-correct' : isIncorrect ? 'is-incorrect' : 'is-missing'}`}
                          >
                            <strong>{player.name}</strong>
                            <span>{isCorrect ? 'ACERTOU' : isIncorrect ? 'ERROU' : 'SEM RESPOSTA'}</span>
                          </div>
                        )
                      })}
                  </div>
                </>
              )}
            </>
          ) : game.current_item === 0 ? <><RoundPoints animate players={players} points={roundPoints} roundNumber={game.current_round - 1} /><RoundIntro roundNumber={game.current_round} /></> : <h2>Aguardando a próxima pergunta...</h2>}
        </div>
      )}

      {game.status === 'playing' && game.current_round === 3 && (
        <div className="screen-center">
          <p className="eyebrow">Rodada 3 — Anagramas {anagram ? `• ${anagram.sequence}/${anagram.totalItems}` : ''}</p>

          {anagram ? (
            <>
              {anagram.status === 'active' && (
                <AnagramReveal
                  itemId={anagram.roundItemId}
                  scrambled={anagram.scrambled}
                  answer={anagram.answer}
                  presentedAt={anagram.presentedAt}
                  selectedAt={anagram.selectedAt}
                  revealed={false}
                />
              )}

              {anagram.status === 'player_answering' && anagramSelected && (
                <div className="anagram-answering-state">
                  <div className="selected-player">{anagramSelected.name} responde!</div>
                  <p>O anagrama está oculto enquanto o jogador responde.</p>
                </div>
              )}

              {anagram.status === 'result' && (
                <div className="anagram-result-state">
                  <AnagramReveal
                    itemId={anagram.roundItemId}
                    scrambled={anagram.scrambled}
                    answer={anagram.answer}
                    presentedAt={anagram.presentedAt}
                    selectedAt={anagram.selectedAt}
                    revealed
                  />
                  {anagramSelected && (
                    <div
                      className={
                        anagram.resultCorrect === true
                          ? 'answer-result correct'
                          : anagram.resultCorrect === false
                            ? 'answer-result incorrect'
                            : 'answer-result'
                      }
                    >
                      <strong>{anagramSelected.name}</strong>
                      <span>
                        {anagram.resultCorrect === true
                          ? 'ACERTOU'
                          : anagram.resultCorrect === false
                            ? 'ERROU'
                            : 'RESULTADO'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : game.current_item === 0 ? (
            <><RoundPoints animate players={players} points={roundPoints} roundNumber={2} /><RoundIntro roundNumber={3} /></>
          ) : (
            <h2>Aguardando o próximo anagrama...</h2>
          )}
        </div>
      )}

      {game.status === 'playing' && game.current_round === 5 && (
        <div className="screen-center">
          <p className="eyebrow">Rodada 5 — 60 segundos</p>
          {game.current_item === 0 ? (
            <><RoundPoints animate players={players} points={roundPoints} roundNumber={4} /><RoundIntro roundNumber={5} /></>
          ) : speedRemaining > 0 ? (
            <>
              <div className={`screen-timer${speedRemaining <= 10 ? " show-urgent" : ""}`}>{speedRemaining}s</div>
              <p>Todos respondendo. Resultados ocultos.</p>
            </>
          ) : speedResultStage === 0 ? (
            <>
              <div className="screen-timer">0s</div>
              <h2>Tempo encerrado!</h2>
              <p>Aguardando o host revelar os resultados.</p>
            </>
          ) : review && review.stage === 1 && review.index > 0 ? (
            <div className="speed-review" key={review.index}>
              <p className="eyebrow">Revisão {review.index} / {review.total} · Pergunta {review.sequence}</p>
              <h2>{review.question}</h2>
              <div className="speed-review-options">{(['A','B','C'] as const).map(option => <div key={option} className={review.revealed && review.correct === option ? 'review-correct' : ''}>{option} — {review.options[option]}</div>)}</div>
              {review.revealed ? <div className="speed-grid">{review.answers.map(answer => <div key={answer.playerId} className={!answer.selected ? 'review-empty' : answer.correct ? 'review-correct' : 'review-wrong'}><strong>{answer.name}</strong><span>{answer.selected ? `${answer.selected} — ${review.options[answer.selected]}` : 'Não respondeu'}</span><small>{answer.selected ? answer.correct ? 'Acertou' : 'Errou' : 'Sem resposta'}</small></div>)}</div> : <p>Aguardando revelação das respostas...</p>}
            </div>
          ) : (
            <>
              <h2>{speedResultStage === 1 ? 'Perguntas respondidas' : 'Resultado da rodada'}</h2>
              <div className="speed-grid">
                {speedResults.map((result) => (
                  <div key={result.playerId}>
                    <strong>{result.name}</strong>
                    <small>{result.answeredCount} perguntas respondidas</small>
                    {speedResultStage >= 2 && <span>{result.correctCount} acertos</span>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {(game.status === 'final_round' || game.status === 'finished') && (
        <div className="screen-center"><p className="eyebrow">Resultado final</p><RoundPoints animate players={players} points={roundPoints} roundNumber={5} /><FinalRanking celebrate players={players} /></div>
      )}

      </div>
      {game.status !== 'waiting' && game.status !== 'final_round' && game.status !== 'finished' && <PositionBoard players={players} responded={game.status === 'playing' && (game.current_round === 2 || game.current_round === 4) && multiple?.status === 'active' && multiple.sequence === game.current_item ? confirmedPlayerIds(answers, multiple.roundItemId) : undefined} />}
      <ErrorBox message={error ?? session.error} />
    </ScreenShell>
  )
}

function ScreenShell({ children, audio }: { children: React.ReactNode; audio?: ReturnType<typeof useShowAudio> }) {
  return (
    <main className="screen-page">
      <header className="screen-header"><span>BALO GAMES</span><strong>Quem Sabe, Sobe</strong>{audio && <div className="show-audio"><button type="button" onClick={() => void audio.toggle()}>{audio.enabled ? "Silenciar" : "Ativar som"}</button><label>Música <input aria-label="Volume da música" type="range" min="0" max="1" step="0.05" value={audio.musicVolume} onChange={e => audio.setMusicVolume(Number(e.target.value))} /></label><label>Efeitos <input aria-label="Volume dos efeitos" type="range" min="0" max="1" step="0.05" value={audio.volume} onChange={e => audio.setVolume(Number(e.target.value))} /></label></div>}</header>
      <section className="screen-content">{children}</section>
    </main>
  )
}
