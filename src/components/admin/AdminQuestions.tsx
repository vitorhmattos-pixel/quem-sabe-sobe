import { useEffect, useMemo, useState } from 'react'
import {
  deleteAdminQuestion,
  duplicateAdminQuestion,
  listAdminQuestions,
  setAdminQuestionActive,
  type AdminQuestion,
} from '../../lib/admin'
import { QuestionEditor } from './QuestionEditor'

type StatusFilter = 'all' | 'active' | 'inactive'

export function AdminQuestions() {
  const [questions, setQuestions] = useState<AdminQuestion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<AdminQuestion | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setQuestions(await listAdminQuestions())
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
      if (difficulty !== 'all' && String(item.difficulty ?? '') !== difficulty) return false
      if (!term) return true
      return [item.question, item.answer_a, item.answer_b, item.answer_c, item.category ?? '']
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(term))
    })
  }, [questions, search, category, difficulty, status])

  function openNew() {
    setEditing(null)
    setEditorOpen(true)
  }

  function openEdit(question: AdminQuestion) {
    setEditing(question)
    setEditorOpen(true)
  }

  async function handleDuplicate(question: AdminQuestion) {
    try {
      await duplicateAdminQuestion(question)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível duplicar a pergunta.')
    }
  }

  async function handleToggle(question: AdminQuestion) {
    try {
      await setAdminQuestionActive(question.id, !question.active)
      setQuestions((current) => current.map((item) => item.id === question.id ? { ...item, active: !question.active } : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o status.')
    }
  }

  async function handleDelete(question: AdminQuestion) {
    if (!window.confirm(`Excluir definitivamente a pergunta “${question.question}”?`)) return
    try {
      await deleteAdminQuestion(question.id)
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
          <h2>Múltipla escolha</h2>
          <p>Crie e organize as perguntas usadas nas rodadas de múltipla escolha e velocidade.</p>
        </div>
        <button className="admin-primary-action" onClick={openNew}>+ Nova pergunta</button>
      </div>

      <section className="admin-panel admin-filter-panel">
        <input className="admin-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar pergunta, alternativa ou categoria..." />
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">Todas as categorias</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="all">Todas as dificuldades</option>
          {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>Dificuldade {value}</option>)}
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
        <section className="admin-panel admin-empty">Nenhuma pergunta encontrada com esses filtros.</section>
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
                  {(['A', 'B', 'C'] as const).map((letter) => {
                    const answer = letter === 'A' ? item.answer_a : letter === 'B' ? item.answer_b : item.answer_c
                    return <span className={item.correct_answer === letter ? 'correct' : ''} key={letter}><strong>{letter}</strong> {answer}</span>
                  })}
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
        <QuestionEditor
          question={editing}
          onCancel={() => setEditorOpen(false)}
          onSaved={() => { setEditorOpen(false); void load() }}
        />
      )}
    </>
  )
}
