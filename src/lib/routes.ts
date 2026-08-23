export type AppView =
  | 'home'
  | 'host'
  | 'player'
  | 'screen'

export interface AppRoute {
  view: AppView
  gameCode: string | null
}

export function getCurrentRoute(): AppRoute {
  const parts = window.location.pathname
    .split('/')
    .filter(Boolean)

  if (parts.length < 2) {
    return {
      view: 'home',
      gameCode: null,
    }
  }

  const [view, gameCode] = parts

  if (
    view !== 'host' &&
    view !== 'player' &&
    view !== 'screen'
  ) {
    return {
      view: 'home',
      gameCode: null,
    }
  }

  return {
    view,
    gameCode: gameCode.toUpperCase(),
  }
}

export function goToHost(gameCode: string) {
  navigateTo(`/host/${gameCode.toUpperCase()}`)
}

export function goToPlayer(gameCode: string) {
  navigateTo(`/player/${gameCode.toUpperCase()}`)
}

export function goToScreen(gameCode: string) {
  navigateTo(`/screen/${gameCode.toUpperCase()}`)
}

export function goHome() {
  navigateTo('/')
}

function navigateTo(path: string) {
  window.history.pushState({}, '', path)

  window.dispatchEvent(
    new PopStateEvent('popstate'),
  )
}