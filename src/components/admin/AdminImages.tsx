import { useEffect, useMemo, useState } from 'react'
import {
  deleteAdminImage,
  duplicateAdminImage,
  getAdminImagePublicUrl,
  listAdminImages,
  setAdminImageActive,
  type AdminImage,
} from '../../lib/admin'
import { ImageEditor } from './ImageEditor'

type StatusFilter = 'all' | 'active' | 'inactive'

export function AdminImages() {
  const [images, setImages] = useState<AdminImage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<AdminImage | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setImages(await listAdminImages())
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as imagens.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const categories = useMemo(
    () => [...new Set(images.map((item) => item.category?.trim()).filter((item): item is string => Boolean(item)))].sort(),
    [images],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    return images.filter((item) => {
      if (status === 'active' && !item.active) return false
      if (status === 'inactive' && item.active) return false
      if (category !== 'all' && item.category !== category) return false
      if (difficulty !== 'all' && String(item.difficulty ?? '') !== difficulty) return false
      if (!term) return true
      return [item.answer, item.category ?? '', item.storage_path]
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(term))
    })
  }, [images, search, category, difficulty, status])

  async function handleDuplicate(image: AdminImage) {
    try {
      await duplicateAdminImage(image)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível duplicar a imagem.')
    }
  }

  async function handleToggle(image: AdminImage) {
    try {
      await setAdminImageActive(image.id, !image.active)
      setImages((current) => current.map((item) => item.id === image.id ? { ...item, active: !image.active } : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o status.')
    }
  }

  async function handleDelete(image: AdminImage) {
    if (!window.confirm(`Excluir definitivamente a imagem “${image.answer}”?`)) return
    try {
      await deleteAdminImage(image)
      setImages((current) => current.filter((item) => item.id !== image.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a imagem.')
    }
  }

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">BANCO DE CONTEÚDO</p>
          <h2>Imagens</h2>
          <p>Faça upload e administre o conteúdo visual da Rodada 1 sem abrir o Storage manualmente.</p>
        </div>
        <button className="admin-primary-action" onClick={() => { setEditing(null); setEditorOpen(true) }}>+ Nova imagem</button>
      </div>

      <section className="admin-panel admin-filter-panel">
        <input className="admin-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar resposta, categoria ou arquivo..." />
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

      <div className="admin-list-summary">{filtered.length} de {images.length} imagens</div>
      {error && <p className="error-box">{error}</p>}

      {loading ? <p>Carregando imagens...</p> : filtered.length === 0 ? (
        <section className="admin-panel admin-empty">Nenhuma imagem encontrada com esses filtros.</section>
      ) : (
        <div className="admin-image-list">
          {filtered.map((item) => (
            <article className={`admin-image-card ${item.active ? '' : 'is-inactive'}`} key={item.id}>
              <div className="admin-image-thumbnail">
                <img src={getAdminImagePublicUrl(item.storage_path)} alt={item.answer} loading="lazy" />
              </div>
              <div className="admin-image-content">
                <div className="admin-question-meta">
                  <span className={item.active ? 'admin-status active' : 'admin-status'}>{item.active ? 'Ativa' : 'Inativa'}</span>
                  {item.category && <span>{item.category}</span>}
                  {item.difficulty && <span>Dificuldade {item.difficulty}</span>}
                </div>
                <h3>{item.answer}</h3>
                <small className="admin-image-path">{item.storage_path}</small>
              </div>
              <div className="admin-card-actions">
                <button onClick={() => { setEditing(item); setEditorOpen(true) }}>Editar</button>
                <button onClick={() => void handleDuplicate(item)}>Duplicar</button>
                <button onClick={() => void handleToggle(item)}>{item.active ? 'Desativar' : 'Ativar'}</button>
                <button className="danger-text" onClick={() => void handleDelete(item)}>Excluir</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editorOpen && (
        <ImageEditor
          image={editing}
          onCancel={() => setEditorOpen(false)}
          onSaved={() => { setEditorOpen(false); void load() }}
        />
      )}
    </>
  )
}
