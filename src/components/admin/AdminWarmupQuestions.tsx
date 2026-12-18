import { useEffect, useMemo, useState } from 'react'
import {
  deleteAdminWarmupQuestion,
  duplicateAdminWarmupQuestion,
  listAdminWarmupQuestions,
  setAdminWarmupQuestionActive,
  type AdminWarmupQuestion,
} from '../../lib/admin'
import { WarmupQuestionEditor } from './WarmupQuestionEditor'

type StatusFilter = 'all' | 'active' | 'inactive'

export function AdminWarmupQuestions() {
  const [questions, setQuestions] = useState<AdminWarmupQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<AdminWarmupQuestion | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setQuestions(await listAdminWarmupQuestions())
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as perguntas.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const categories = useMemo(
    () => [...new Set(questions.map((item) => item.category?.trim()).filter((item): item is string => Boolean(item)))].sort(),
    [questions],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    return questions.filter((item) => {
      if (status === 'active' && !item.active) return false
      if (status === 'inactive' && item.active) return false
      if (category !== 'all' && item.category !== category) return false
      if (!term) return true
      return [item.question, item.answer, item.category ?? '']
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(term))
    })
  }, [questions, search, category, status])

  function openNew() {
    setEditing(null)
    setEditorOpen(true)
  }

  function openEdit(question: AdminWarmupQuestion) {
    setEditing(question)
    setEditorOpen(true)
  }

  async function handleDuplicate(question: AdminWarmupQuestion) {
    try {
      await duplicateAdminWarmupQuestion(question)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível duplicar a pergunta.')
    }
  }

  async function handleToggle(question: AdminWarmupQuestion) {
    try {
      await setAdminWarmupQuestionActive(question.id, !question.active)
      setQuestions((current) => current.map((item) => item.id === question.id ? { ...item, active: !question.active } : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o status.')
    }
  }

  async function handleDelete(question: AdminWarmupQuestion) {
    if (!window.confirm(`Excluir definitivamente a pergunta “${question.question}”?`)) return
    try {
      await deleteAdminWarmupQuestion(question.id)
      setQuestions((current) => current.filter((item) => item.id !== question.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a pergunta.')
    }
  }

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">BANCO DE CONTEÚDO</p>
          <h2>Aquecimento</h2>
          <p>Perguntas fáceis com uma única resposta, respondidas em voz alta. O gabarito é exibido apenas ao host.</p>
        </div>
        <button className="admin-primary-action" onClick={openNew}>+ Nova pergunta</button>
      </div>

      <section className="admin-panel admin-filter-panel">
        <input className="admin-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar pergunta, resposta ou categoria..." />
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">Todas as categorias</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
          <option value="all">Ativas e inativas</option>
          <option value="active">Somente ativas</option>
          <option value="inactive">Somente inativas</option>
        </select>
      </section>

      <div className="admin-list-summary">{filtered.length} de {questions.length} perguntas</div>
      {error && <p className="error-box">{error}</p>}

      {loading ? (
        <p>Carregando perguntas...</p>
      ) : filtered.length === 0 ? (
        <section className="admin-panel admin-empty">Nenhuma pergunta de aquecimento encontrada. Cadastre uma nova pergunta ou importe uma lista.</section>
      ) : (
        <div className="admin-question-list">
          {filtered.map((item) => (
            <article className={`admin-question-card ${item.active ? '' : 'is-inactive'}`} key={item.id}>
              <div className="admin-question-main">
                <div className="admin-question-meta">
                  <span className={item.active ? 'admin-status active' : 'admin-status'}>{item.active ? 'Ativa' : 'Inativa'}</span>
                  {item.category && <span>{item.category}</span>}
                  {item.difficulty && <span>Dificuldade {item.difficulty}</span>}
                </div>
                <h3>{item.question}</h3>
                <div className="admin-answer-preview">
                  <span className="correct warmup-answer-preview"><strong>Resposta:</strong> {item.answer}</span>
                </div>
              </div>
              <div className="admin-card-actions">
                <button onClick={() => openEdit(item)}>Editar</button>
                <button onClick={() => void handleDuplicate(item)}>Duplicar</button>
                <button onClick={() => void handleToggle(item)}>{item.active ? 'Desativar' : 'Ativar'}</button>
                <button className="danger-text" onClick={() => void handleDelete(item)}>Excluir</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editorOpen && (
        <WarmupQuestionEditor
          question={editing}
          onCancel={() => setEditorOpen(false)}
          onSaved={() => { setEditorOpen(false); void load() }}
        />
      )}
    </>
  )
}
