import { lazy, Suspense, useEffect, useState } from 'react'
import './App.css'
import { createGame, joinGame } from './lib/games'
import {
  getCurrentRoute,
  goToHost,
  goToPlayer,
  type AppRoute,
} from './lib/routes'
import type { AdminPage } from './components/admin/AdminView'

const AdminView = lazy(() => import('./components/admin/AdminView').then((module) => ({ default: module.AdminView })))
const HostView = lazy(() => import('./components/game/HostView').then((module) => ({ default: module.HostView })))
const PlayerView = lazy(() => import('./components/game/PlayerView').then((module) => ({ default: module.PlayerView })))
const ScreenView = lazy(() => import('./components/game/ScreenView').then((module) => ({ default: module.ScreenView })))

function RouteFallback() {
  return <main className="app"><section className="game-card"><p>Carregando...</p></section></main>
}

function App() {
  const initialJoinCode = new URLSearchParams(window.location.search).get('join')?.trim().toUpperCase() ?? ''
  const [route, setRoute] = useState<AppRoute>(getCurrentRoute())
  const [mode, setMode] = useState<'menu' | 'create' | 'join'>(initialJoinCode ? 'join' : 'menu')
  const [playerLimit, setPlayerLimit] = useState(6)
  const [gameCode, setGameCode] = useState(initialJoinCode)
  const [playerName, setPlayerName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const update = () => setRoute(getCurrentRoute())
    window.addEventListener('popstate', update)
    return () => window.removeEventListener('popstate', update)
  }, [])

  async function handleCreateGame() {
    setLoading(true)
    setError(null)
    try {
      const game = await createGame(playerLimit)
      goToHost(game.code)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível criar a partida.')
    } finally {
      setLoading(false)
    }
  }

  async function handleJoinGame() {
    setLoading(true)
    setError(null)
    try {
      await joinGame(gameCode, playerName)
      goToPlayer(gameCode)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível entrar na partida.')
    } finally {
      setLoading(false)
    }
  }

  const adminPath = window.location.pathname.replace(/\/+$/, '')
  const adminPages: Record<string, AdminPage> = {
    '/admin': 'dashboard',
    '/admin/dashboard': 'dashboard',
    '/admin/questions': 'questions',
    '/admin/anagrams': 'anagrams',
    '/admin/images': 'images',
    '/admin/import': 'import',
    '/admin/settings': 'settings',
  }
  const adminPage = adminPages[adminPath]
  if (adminPage) {
    return <Suspense fallback={<RouteFallback />}><AdminView page={adminPage} /></Suspense>
  }

  if (route.view === 'host' && route.gameCode) {
    return <Suspense fallback={<RouteFallback />}><HostView gameCode={route.gameCode} /></Suspense>
  }
  if (route.view === 'player' && route.gameCode) {
    return <Suspense fallback={<RouteFallback />}><PlayerView gameCode={route.gameCode} /></Suspense>
  }
  if (route.view === 'screen' && route.gameCode) {
    return <Suspense fallback={<RouteFallback />}><ScreenView gameCode={route.gameCode} /></Suspense>
  }

  return (
    <main className="app">
      <section className="game-card home-card">
        <div className="brand">BALO GAMES</div>
        <h1>Quem Sabe,<br />Sobe</h1>
        <p className="subtitle">Um jogo de perguntas, velocidade e posições.</p>

        {mode === 'menu' && (
          <div className="home-actions">
            <button className="primary-button" onClick={() => setMode('create')}>Criar partida</button>
            <button className="secondary-button" onClick={() => setMode('join')}>Entrar em uma partida</button>
          </div>
        )}

        {mode === 'create' && (
          <div className="form">
            <label htmlFor="limit">Máximo de jogadores</label>
            <select id="limit" value={playerLimit} onChange={(event) => setPlayerLimit(Number(event.target.value))}>
              {[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <button className="primary-button" disabled={loading} onClick={handleCreateGame}>{loading ? 'Criando...' : 'Criar partida'}</button>
            <button className="secondary-button" disabled={loading} onClick={() => setMode('menu')}>Voltar</button>
          </div>
        )}

        {mode === 'join' && (
          <div className="form">
            <label htmlFor="code">Código da partida</label>
            <input id="code" value={gameCode} maxLength={5} autoComplete="off" onChange={(event) => setGameCode(event.target.value.toUpperCase())} placeholder="ABCDE" />
            <label htmlFor="name">Seu nome</label>
            <input id="name" autoFocus={Boolean(initialJoinCode)} value={playerName} maxLength={50} onChange={(event) => setPlayerName(event.target.value)} placeholder="Nome" />
            <button className="primary-button" disabled={loading || gameCode.trim().length !== 5 || playerName.trim().length === 0} onClick={handleJoinGame}>{loading ? 'Entrando...' : 'Entrar'}</button>
            <button className="secondary-button" disabled={loading} onClick={() => setMode('menu')}>Voltar</button>
          </div>
        )}

        {error && <p className="error-box">{error}</p>}
      </section>
    </main>
  )
}

export default App
