import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Player, PlayerAnswer } from '../../types/game'

export function sortedPlayers(players: Player[]) {
  return [...players].sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
}

export function confirmedPlayerIds(answers: PlayerAnswer[], itemId: string) {
  return new Set(answers.filter(a => a.round_item_id === itemId && ['confirmed', 'correct', 'incorrect'].includes(a.status)).map(a => a.player_id))
}

export function PositionBoard({ players, compact = false, responded }: { players: Player[]; compact?: boolean; responded?: ReadonlySet<string> }) {
  const board = useRef<HTMLDivElement>(null)
  const previousRects = useRef(new Map<string, DOMRect>())
  const activeMoves = useRef(new Map<string, Animation>())
  const orderKey = JSON.stringify(sortedPlayers(players).map(p => p.id))
  useLayoutEffect(() => {
    const root = board.current
    if (!root) return
    const next = new Map<string, DOMRect>()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    root.querySelectorAll<HTMLElement>('[data-position-player]').forEach(node => {
      const id = node.dataset.positionPlayer!
      const old = previousRects.current.get(id)
      activeMoves.current.get(id)?.cancel()
      const rect = node.getBoundingClientRect()
      next.set(id, rect)
      if (old && !reduced && root.closest('.screen-page') && typeof node.animate === 'function') {
        const x = old.left - rect.left, y = old.top - rect.top
        if (Math.abs(x) + Math.abs(y) > 2) {
          const animation = node.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' })
          activeMoves.current.set(id, animation)
        }
      }
    })
    previousRects.current = next
  }, [orderKey])
  useEffect(() => () => { activeMoves.current.forEach(a => a.cancel()); activeMoves.current.clear(); previousRects.current.clear() }, [])
  const previousPositions = useRef<Map<string, number | null>>(new Map())
  const initialized = useRef(false)
  const clearTimer = useRef<number | null>(null)
  const [movements, setMovements] = useState<Record<string, {
    from: number | null
    to: number
    direction: 'up' | 'down' | 'assigned'
  }>>({})

  useEffect(() => {
    const current = new Map(
      players.map((player) => [player.id, player.position ?? null]),
    )

    if (!initialized.current) {
      previousPositions.current = current
      initialized.current = true
      return
    }

    const nextMovements: Record<string, {
      from: number | null
      to: number
      direction: 'up' | 'down' | 'assigned'
    }> = {}

    for (const player of players) {
      const before = previousPositions.current.get(player.id) ?? null
      const after = player.position ?? null

      if (after === null || before === after) continue

      nextMovements[player.id] = {
        from: before,
        to: after,
        direction:
          before === null
            ? 'assigned'
            : after < before
              ? 'up'
              : 'down',
      }
    }

    previousPositions.current = current

    if (Object.keys(nextMovements).length > 0) {
      setMovements(nextMovements)

      if (clearTimer.current !== null) {
        window.clearTimeout(clearTimer.current)
      }

      clearTimer.current = window.setTimeout(() => {
        setMovements({})
        clearTimer.current = null
      }, 4000)
    }
  }, [players])

  useEffect(() => () => {
    if (clearTimer.current !== null) {
      window.clearTimeout(clearTimer.current)
    }
  }, [])

  return (
    <div ref={board} className={compact ? 'position-board compact' : 'position-board'}>
      {sortedPlayers(players).map((player) => {
        const movement = movements[player.id]
        const movementClass = movement
          ? ` position-${movement.direction}`
          : ''

        return (
          <div className={`position-pill${movementClass}`} key={player.id} data-position-player={player.id}>
            <strong>{player.position ?? '-'}</strong>
            <span>{player.name}</span>
            <small>{player.score} pts</small>
            {responded && (
              <span className={`response-indicator ${responded.has(player.id) ? 'response-confirmed' : 'response-pending'}`}>
                {responded.has(player.id) ? '✓ Respondeu' : '… Aguardando'}
              </span>
            )}
            {movement && (
              <em className="position-change" aria-live="polite">
                {movement.direction === 'up'
                  ? `↑ Subiu para ${movement.to}º`
                  : movement.direction === 'down'
                    ? `↓ Desceu para ${movement.to}º`
                    : `● Ficou em ${movement.to}º`}
              </em>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function FinalRanking({ players, celebrate = false }: { players: Player[]; celebrate?: boolean }) {
  const ranked = useMemo(() => {
    const ordered = [...players].sort((a, b) => b.score - a.score || (a.position ?? 999) - (b.position ?? 999))
    let previousScore: number | null = null
    let previousRank = 0
    return ordered.map((player, index) => {
      const rank = player.score === previousScore ? previousRank : index + 1
      previousScore = player.score
      previousRank = rank
      return { ...player, rank }
    })
  }, [players])

  return (
    <div className={`ranking${celebrate ? ' celebration-ranking' : ''}`}>
      {celebrate && ranked.length > 0 && <>
        <div className="winner-banner"><strong>{ranked.filter(p => p.rank === 1).length > 1 ? 'CAMPEÕES!' : 'CAMPEÃO!'}</strong><span>{ranked.filter(p => p.rank === 1).map(p => p.name).join(' • ')}</span></div>
        <div className="celebration-podium">{ranked.filter(p => p.rank <= 3).map(p => <div key={p.id} className={`podium-place podium-${p.rank}`}><strong>{p.rank}º</strong><span>{p.name}</span><b>{p.score} pts</b></div>)}</div>
        <div className="celebration-confetti" aria-hidden="true">{Array.from({length: 48}, (_, i) => <i key={i} style={{left: `${(i * 37) % 100}%`, background: ['#ffd36a','#a78bfa','#22d3ee','#86efac'][i % 4], animationDelay: `${(i % 12) * .12}s`, animationDuration: `${2.4 + (i % 5) * .22}s`}} />)}</div>
      </>}
      {ranked.map((player) => (
        <div className={`ranking-row${celebrate && player.rank === 1 ? " ranking-winner" : ""}`} key={player.id}>
          <strong>{player.rank}</strong>
          <span>{player.name}</span>
          <b>{player.score} pts</b>
        </div>
      ))}
    </div>
  )
}

export function ImageReveal({
  itemId,
  imageUrl,
  presentedAt: _presentedAt,
  revealed,
}: {
  itemId: string
  imageUrl: string
  presentedAt: string | null
  revealed: boolean
}) {
  const totalPieces = 48
  const secondsPerPiece = 2
  const [revealCount, setRevealCount] = useState(0)

  useEffect(() => {
    // Cada imagem começa totalmente coberta. O relógio é local à exibição,
    // evitando diferenças entre o relógio do dispositivo e o timestamp do banco.
    setRevealCount(0)

    if (revealed) return

    const timer = window.setInterval(() => {
      setRevealCount((current) =>
        Math.min(totalPieces, current + 1),
      )
    }, secondsPerPiece * 1000)

    return () => window.clearInterval(timer)
  }, [itemId, imageUrl, revealed])

  const visibleCount = revealed ? totalPieces : revealCount

  // A ordem é estável para o mesmo item, mas espalhada pela imagem.
  const revealOrder = useMemo(
    () =>
      Array.from({ length: totalPieces }, (_, index) => index).sort(
        (a, b) => seededValue(itemId, a) - seededValue(itemId, b),
      ),
    [itemId],
  )

  const revealedIndexes = new Set(
    revealOrder.slice(0, visibleCount),
  )

  return (
    <div className="image-stage">
      <img src={imageUrl} alt="Imagem da rodada" />

      {!revealed && (
        <div className="image-cover">
          {Array.from({ length: totalPieces }).map(
            (_, index) => (
              <div
                key={index}
                className={
                  revealedIndexes.has(index)
                    ? 'cover-piece'
                    : 'cover-piece visible'
                }
              />
            ),
          )}
        </div>
      )}
    </div>
  )
}

export function AnagramReveal({
  itemId,
  scrambled,
  answer,
  presentedAt,
  revealed,
}: {
  itemId: string
  scrambled: string
  answer: string
  presentedAt: string | null
  selectedAt: string | null
  revealed: boolean
}) {
  const answerCharacters = Array.from(answer)
  const revealableIndexes = answerCharacters
    .map((letter, index) => ({ letter, index }))
    .filter(({ letter }) => letter !== ' ')
    .map(({ index }) => index)

  const revealOrder = useMemo(
    () => seededShuffle(revealableIndexes, `${itemId}:${answer}`),
    [itemId, answer],
  )

  const [revealCount, setRevealCount] = useState(0)

  useEffect(() => {
    // Cada novo item começa do zero na tela. Isso evita que uma tela que
    // demorou para carregar "alcance" o tempo perdido revelando várias
    // letras de uma vez.
    setRevealCount(0)

    if (revealed) {
      return
    }

    const timer = window.setInterval(() => {
      setRevealCount((current) =>
        Math.min(revealableIndexes.length, current + 1),
      )
    }, 4000)

    return () => window.clearInterval(timer)
  }, [itemId, answer, presentedAt, revealed, revealableIndexes.length])

  const visibleCount = revealed
    ? revealableIndexes.length
    : revealCount

  const revealedIndexes = new Set(
    revealOrder.slice(0, visibleCount),
  )

  return (
    <div className="anagram-stage">
      <div className="anagram-letter-row" aria-label={scrambled}>
        {Array.from(scrambled).map((letter, index) => (
          <span
            className={letter === ' ' ? 'anagram-letter-cell space' : 'anagram-letter-cell'}
            key={`top-${index}`}
          >
            {letter === ' ' ? '\u00a0' : letter}
          </span>
        ))}
      </div>

      <div className="anagram-letter-row anagram-answer-row" aria-label="Revelação da palavra correta">
        {answerCharacters.map((letter, index) => {
          const isSpace = letter === ' '
          const isVisible = revealed || revealedIndexes.has(index)
          return (
            <span
              className={isSpace ? 'anagram-letter-cell space' : 'anagram-letter-cell hint-cell'}
              key={`bottom-${index}`}
            >
              {isSpace ? '\u00a0' : isVisible ? letter : '_'}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export function ErrorBox({ message }: { message: string | null }) {
  return message ? <p className="error-box">{message}</p> : null
}

function seededShuffle(values: number[], seed: string) {
  const result = [...values]
  let state = hashSeed(seed) || 0x6d2b79f5

  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }

  return result
}

function hashSeed(seed: string) {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function seededValue(seed: string, index: number) {
  let hash = index + 17
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  return hash
}

export const ROUND_EXPLANATIONS: Record<number, { title: string; description: string }> = {
  0: {
    title: 'Aquecimento',
    description: 'Cada jogador pode responder uma vez. Se acertar, recebe a melhor posição disponível; se errar, recebe a pior. O último jogador fica com a posição restante. O aquecimento não dá pontos.',
  },
  1: {
    title: 'Rodada 1 — Imagens',
    description: 'São 5 imagens reveladas aos poucos na tela principal. O primeiro a apertar responde em voz alta. Acertou: sobe uma posição. Errou: desce uma posição.',
  },
  2: {
    title: 'Rodada 2 — Múltipla escolha',
    description: 'São 10 perguntas com 3 alternativas. Todos respondem no celular e precisam confirmar. Depois que todos responderem, o host valida e as posições são recalculadas.',
  },
  3: {
    title: 'Rodada 3 — Anagramas',
    description: 'São 10 anagramas. A palavra correta vai sendo revelada aos poucos e em ordem aleatória na tela principal. O primeiro a apertar responde em voz alta. Acertou: sobe uma posição. Errou: desce uma posição.',
  },
  4: {
    title: 'Rodada 4 — Múltipla escolha',
    description: 'Mesmo formato da Rodada 2: 10 perguntas, 3 alternativas e confirmação obrigatória. Todos respondem e o host valida antes de avançar.',
  },
  5: {
    title: 'Rodada 5 — 60 segundos',
    description: 'Cada jogador responde no próprio ritmo por 60 segundos, até o máximo de 30 perguntas. Não há mudança de posição. Quem tiver mais acertos recebe 10 × o número de jogadores; em caso de empate, todos os líderes recebem a pontuação completa.',
  },
}

export function RoundIntro({ roundNumber }: { roundNumber: number }) {
  const info = ROUND_EXPLANATIONS[roundNumber]
  if (!info) return null
  return (
    <section className="round-intro">
      <p className="eyebrow">Como funciona</p>
      <p>{info.description}</p>
    </section>
  )
}

export function WarmupResultCard({
  playerName,
  correct,
  position,
}: {
  playerName: string
  correct: boolean
  position: number
}) {
  return (
    <section className={correct ? 'warmup-result correct' : 'warmup-result incorrect'}>
      <p className="eyebrow">Resultado do aquecimento</p>
      <h2>{playerName} {correct ? 'ACERTOU' : 'ERROU'}</h2>
      <strong>Vai para a posição {position}º</strong>
    </section>
  )
}

export function WarmupSummary({
  players,
  results,
}: {
  players: Player[]
  results: { playerId: string; correct: boolean; position: number }[]
}) {
  if (players.length === 0) return null
  const byPlayer = new Map(results.map((result) => [result.playerId, result]))

  return (
    <section className="warmup-summary">
      <p className="eyebrow">Resultado do aquecimento</p>
      <div className="warmup-summary-grid">
        {sortedPlayers(players).map((player) => {
          const result = byPlayer.get(player.id)
          return (
            <div className="warmup-summary-row" key={player.id}>
              <strong>{player.name}</strong>
              <span className={result ? (result.correct ? 'is-correct' : 'is-incorrect') : 'is-leftover'}>
                {result ? (result.correct ? 'ACERTOU' : 'ERROU') : 'POSIÇÃO RESTANTE'}
              </span>
              <b>{player.position ?? result?.position ?? '-'}º</b>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function AnimatedPoints({ value }: { value: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 850)
      setShown(Math.round(value * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span className={value > 0 ? 'animated-points' : ''}>+{shown} pts</span>
}

export function RoundPoints({
  players,
  points,
  roundNumber,
  animate = false,
}: {
  players: Player[]
  animate?: boolean
  points: { playerId: string; points: number }[]
  roundNumber: number
}) {
  if (points.length === 0) return null
  const byPlayer = new Map(points.map((row) => [row.playerId, row.points]))
  return (
    <section className="round-points">
      <p className="eyebrow">Fim da Rodada {roundNumber}</p>
      <h2>Pontos ganhos</h2>
      <div className="round-points-grid">
        {sortedPlayers(players).map((player) => (
          <div className="round-points-row" key={player.id}>
            <strong>{player.name}</strong>
            <>{animate ? <AnimatedPoints key={`${roundNumber}:${player.id}`} value={byPlayer.get(player.id) ?? 0} /> : <span>+{byPlayer.get(player.id) ?? 0} pts</span>}</>
          </div>
        ))}
      </div>
    </section>
  )
}
