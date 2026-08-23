import { useEffect, useMemo, useState } from 'react'
import {
  deleteAdminAnagram,
  duplicateAdminAnagram,
  listAdminAnagrams,
  setAdminAnagramActive,
  type AdminAnagram,
} from '../../lib/admin'
import { AnagramEditor } from './AnagramEditor'

type StatusFilter = 'all' | 'active' | 'inactive'

export function AdminAnagrams() {
  const [anagrams, setAnagrams] = useState<AdminAnagram[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<AdminAnagram | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setAnagrams(await listAdminAnagrams())
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os anagramas.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const categories = useMemo(
    () => [...new Set(anagrams.map((item) => item.category?.trim()).filter((item): item is string => Boolean(item)))].sort(),
    [anagrams],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    return anagrams.filter((item) => {
      if (status === 'active' && !item.active) return false
      if (status === 'inactive' && item.active) return false
      if (category !== 'all' && item.category !== category) return false
      if (difficulty !== 'all' && String(item.difficulty ?? '') !== difficulty) return false
      if (!term) return true
      return [item.answer ?? item.word ?? '', item.scrambled ?? '', item.category ?? '']
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(term))
    })
  }, [anagrams, search, category, difficulty, status])

  function openNew() {
    setEditing(null)
    setEditorOpen(true)
  }

  function openEdit(anagram: AdminAnagram) {
    setEditing(anagram)
    setEditorOpen(true)
  }

  async function handleDuplicate(anagram: AdminAnagram) {
    try {
      await duplicateAdminAnagram(anagram)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível duplicar o anagrama.')
    }
  }

  async function handleToggle(anagram: AdminAnagram) {
    try {
      await setAdminAnagramActive(anagram.id, !anagram.active)
      setAnagrams((current) => current.map((item) => item.id === anagram.id ? { ...item, active: !anagram.active } : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o status.')
    }
  }

  async function handleDelete(anagram: AdminAnagram) {
    const answer = anagram.answer ?? anagram.word ?? 'este anagrama'
    if (!window.confirm(`Excluir definitivamente “${answer}”?`)) return
    try {
      await deleteAdminAnagram(anagram.id)
      setAnagrams((current) => current.filter((item) => item.id !== anagram.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o anagrama.')
    }
  }

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">BANCO DE CONTEÚDO</p>
          <h2>Anagramas</h2>
          <p>Cadastre as palavras da Rodada 3 e gere o embaralhamento sem precisar abrir o Supabase.</p>
        </div>
        <button className="admin-primary-action" onClick={openNew}>+ Novo anagrama</button>
      </div>

      <section className="admin-panel admin-filter-panel">
        <input className="admin-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar palavra, anagrama ou categoria..." />
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">Todas as categorias</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="all">Todas as dificuldades</option>
          {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>Dificuldade {value}</option>)}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
          <option value="all">Ativos e inativos</option>
          <option value="active">Somente ativos</option>
          <option value="inactive">Somente inativos</option>
        </select>
      </section>

      <div className="admin-list-summary">{filtered.length} de {anagrams.length} anagramas</div>
      {error && <p className="error-box">{error}</p>}

      {loading ? (
        <p>Carregando anagramas...</p>
      ) : filtered.length === 0 ? (
        <section className="admin-panel admin-empty">Nenhum anagrama encontrado com esses filtros.</section>
      ) : (
        <div className="admin-question-list">
          {filtered.map((item) => (
            <article className={`admin-question-card ${item.active ? '' : 'is-inactive'}`} key={item.id}>
              <div className="admin-question-main">
                <div className="admin-question-meta">
                  <span className={item.active ? 'admin-status active' : 'admin-status'}>{item.active ? 'Ativo' : 'Inativo'}</span>
                  {item.category && <span>{item.category}</span>}
                  {item.difficulty && <span>Dificuldade {item.difficulty}</span>}
                </div>
                <h3 className="admin-anagram-answer">{item.answer ?? item.word ?? 'Sem resposta'}</h3>
                <div className="admin-anagram-card-preview">
                  <small>Anagrama</small>
                  <strong>{item.scrambled ?? '—'}</strong>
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
        <AnagramEditor
          anagram={editing}
          onCancel={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false)
            void load()
          }}
        />
      )}
    </>
  )
}
