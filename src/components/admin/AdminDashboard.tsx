import { useEffect, useState } from 'react'
import { getAdminDashboardStats, type AdminDashboardStats } from '../../lib/admin'

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getAdminDashboardStats().then(setStats).catch((err) => {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o dashboard.')
    })
  }, [])

  if (error) return <p className="error-box">{error}</p>
  if (!stats) return <p>Carregando indicadores...</p>

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">VISÃO GERAL</p>
          <h2>Dashboard</h2>
          <p>Um retrato rápido do conteúdo disponível para as partidas.</p>
        </div>
      </div>

      <div className="admin-stat-grid">
        <StatCard title="Aquecimento" {...stats.warmup} />
        <StatCard title="Múltipla escolha" {...stats.questions} />
        <StatCard title="Anagramas" {...stats.anagrams} />
        <StatCard title="Imagens" {...stats.images} />
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Categorias das perguntas</h3>
            <p>Distribuição atual da base de múltipla escolha.</p>
          </div>
        </div>
        {stats.categories.length === 0 ? (
          <p>Nenhuma categoria cadastrada.</p>
        ) : (
          <div className="admin-category-list">
            {stats.categories.map((item) => (
              <div key={item.category}>
                <span>{item.category}</span>
                <strong>{item.count}</strong>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

function StatCard({ title, total, active, inactive }: { title: string; total: number; active: number; inactive: number }) {
  return (
    <section className="admin-stat-card">
      <span>{title}</span>
      <strong>{total}</strong>
      <small>{active} ativos · {inactive} inativos</small>
    </section>
  )
}
