import { useState, type FormEvent } from 'react'
import { adminSignIn } from '../../lib/admin'

interface AdminLoginProps {
  onSignedIn: () => void
}

export function AdminLogin({ onSignedIn }: AdminLoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)

    try {
      await adminSignIn(email, password)
      onSignedIn()
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível entrar no painel.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="app admin-login-page">
      <section className="game-card admin-login-card">
        <div className="brand">BALO GAMES</div>
        <div className="admin-kicker">ADMINISTRAÇÃO</div>
        <h1 className="admin-login-title">Conteúdo</h1>
        <p className="subtitle">Entre com a conta administrativa do Supabase.</p>

        <form className="form" onSubmit={handleSubmit}>
          <label htmlFor="admin-email">E-mail</label>
          <input
            id="admin-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@exemplo.com"
            required
          />

          <label htmlFor="admin-password">Senha</label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <button className="primary-button" disabled={loading || !email.trim() || !password}>
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        {error && <p className="error-box">{error}</p>}
        <a className="admin-back-link" href="/">← Voltar ao jogo</a>
      </section>
    </main>
  )
}
