import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { adminSignOut, getCurrentAuthUser, isCurrentUserAdmin } from '../../lib/admin'
import { AdminLogin } from './AdminLogin'

const AdminDashboard = lazy(() => import('./AdminDashboard').then((module) => ({ default: module.AdminDashboard })))
const AdminWarmupQuestions = lazy(() => import('./AdminWarmupQuestions').then((module) => ({ default: module.AdminWarmupQuestions })))
const AdminQuestions = lazy(() => import('./AdminQuestions').then((module) => ({ default: module.AdminQuestions })))
const AdminAnagrams = lazy(() => import('./AdminAnagrams').then((module) => ({ default: module.AdminAnagrams })))
const AdminImages = lazy(() => import('./AdminImages').then((module) => ({ default: module.AdminImages })))
const AdminSettings = lazy(() => import('./AdminSettings').then((module) => ({ default: module.AdminSettings })))
const AdminPlans = lazy(() => import('./AdminPlans').then((module) => ({ default: module.AdminPlans })))
const AdminImport = lazy(() => import('./AdminImport').then((module) => ({ default: module.AdminImport })))

export type AdminPage = 'dashboard' | 'warmup' | 'questions' | 'anagrams' | 'images' | 'import' | 'settings' | 'plans'

interface AdminViewProps {
  page: AdminPage
}

export function AdminView({ page }: AdminViewProps) {
  const [checking, setChecking] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const checkAccess = useCallback(async () => {
    setChecking(true)
    setError(null)
    try {
      const user = await getCurrentAuthUser()
      if (!user || user.is_anonymous) {
        setAuthorized(false)
        setUserEmail(null)
        return
      }
      const allowed = await isCurrentUserAdmin()
      setAuthorized(allowed)
      setUserEmail(allowed ? user.email ?? null : null)
    } catch (err) {
      console.error(err)
      setAuthorized(false)
      setError(err instanceof Error ? err.message : 'Não foi possível verificar o acesso administrativo.')
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => { void checkAccess() }, [checkAccess])

  async function handleSignOut() {
    try {
      await adminSignOut()
      setAuthorized(false)
      setUserEmail(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível sair.')
    }
  }

  if (checking) {
    return <main className="app"><section className="game-card"><p>Verificando acesso administrativo...</p></section></main>
  }

  if (!authorized) {
    return <AdminLogin onSignedIn={() => void checkAccess()} />
  }

  return (
    <main className="admin-app">
      <aside className="admin-sidebar">
        <div>
          <div className="brand">BALO GAMES</div>
          <strong className="admin-product-name">Admin</strong>
        </div>

        <nav>
          <a className={page === 'dashboard' ? 'active' : ''} href="/admin/dashboard">Dashboard</a>
          <a className={page === 'warmup' ? 'active' : ''} href="/admin/warmup">Aquecimento</a>
          <a className={page === 'questions' ? 'active' : ''} href="/admin/questions">Múltipla escolha</a>
          <a className={page === 'anagrams' ? 'active' : ''} href="/admin/anagrams">Anagramas</a>
          <a className={page === 'images' ? 'active' : ''} href="/admin/images">Imagens</a>
          <a className={page === 'plans' ? 'active' : ''} href="/admin/plans">Partidas planejadas</a>
          <a className={page === 'import' ? 'active' : ''} href="/admin/import">Importar</a>
          <a className={page === 'settings' ? 'active' : ''} href="/admin/settings">Configurações</a>
        </nav>

        <div className="admin-sidebar-footer">
          {userEmail && <small>{userEmail}</small>}
          <a href="/">Abrir jogo</a>
          <button onClick={() => void handleSignOut()}>Sair</button>
        </div>
      </aside>

      <section className="admin-main">
        {error && <p className="error-box">{error}</p>}
        <Suspense fallback={<p>Carregando área administrativa...</p>}>
          {page === 'dashboard' ? <AdminDashboard />
            : page === 'warmup' ? <AdminWarmupQuestions />
            : page === 'questions' ? <AdminQuestions />
              : page === 'anagrams' ? <AdminAnagrams />
                : page === 'images' ? <AdminImages />
                  : page === 'plans' ? <AdminPlans />
                : page === 'import' ? <AdminImport />
                    : <AdminSettings />}
        </Suspense>
      </section>
    </main>
  )
}
