import { useEffect, useState, type FormEvent } from 'react'
import {
  createAdminAnagram,
  updateAdminAnagram,
  type AdminAnagram,
  type AdminAnagramInput,
} from '../../lib/admin'

interface AnagramEditorProps {
  anagram: AdminAnagram | null
  onSaved: () => void
  onCancel: () => void
}

const emptyForm: AdminAnagramInput = {
  answer: '',
  scrambled: '',
  category: '',
  difficulty: 1,
  active: true,
}

function shuffledFrom(answer: string): string {
  const trimmed = answer.trim().toLocaleUpperCase('pt-BR')
  if (!trimmed) return ''

  const positions: Array<{ index: number; char: string }> = []
  const result = Array.from(trimmed)
  result.forEach((char, index) => {
    if (!/\s/u.test(char)) positions.push({ index, char })
  })

  if (positions.length < 2) return trimmed

  const original = positions.map((item) => item.char).join('')
  let shuffled = [...positions]
  for (let attempt = 0; attempt < 8; attempt += 1) {
    shuffled = [...positions]
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    if (shuffled.map((item) => item.char).join('') !== original) break
  }

  positions.forEach((position, index) => {
    result[position.index] = shuffled[index].char
  })
  return result.join('')
}

export function AnagramEditor({ anagram, onSaved, onCancel }: AnagramEditorProps) {
  const [form, setForm] = useState<AdminAnagramInput>(emptyForm)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!anagram) {
      setForm(emptyForm)
      return
    }
    setForm({
      answer: anagram.answer ?? anagram.word ?? '',
      scrambled: anagram.scrambled ?? '',
      category: anagram.category ?? '',
      difficulty: anagram.difficulty,
      active: anagram.active,
    })
  }, [anagram])

  function patch(values: Partial<AdminAnagramInput>) {
    setForm((current) => ({ ...current, ...values }))
  }

  function handleGenerate() {
    patch({ scrambled: shuffledFrom(form.answer) })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      if (anagram) await updateAdminAnagram(anagram.id, form)
      else await createAdminAnagram(form)
      onSaved()
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o anagrama.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onCancel()
    }}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="anagram-editor-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-kicker">{anagram ? 'EDITAR' : 'NOVO CONTEÚDO'}</p>
            <h2 id="anagram-editor-title">{anagram ? 'Editar anagrama' : 'Novo anagrama'}</h2>
          </div>
          <button className="admin-icon-button" type="button" onClick={onCancel} aria-label="Fechar">×</button>
        </div>

        <form className="admin-editor-form" onSubmit={handleSubmit}>
          <label>
            <span>Palavra / resposta correta</span>
            <input
              value={form.answer}
              onChange={(event) => patch({ answer: event.target.value })}
              placeholder="Ex.: ELEFANTE"
              required
            />
          </label>

          <label>
            <span>Anagrama apresentado</span>
            <div className="admin-inline-field">
              <input
                value={form.scrambled}
                onChange={(event) => patch({ scrambled: event.target.value })}
                placeholder="Ex.: FETELANE"
                required
              />
              <button type="button" className="secondary-button" onClick={handleGenerate} disabled={!form.answer.trim()}>
                Embaralhar
              </button>
            </div>
          </label>

          <div className="admin-anagram-preview" aria-label="Prévia do anagrama">
            <small>Prévia</small>
            <strong>{form.scrambled.trim() || '—'}</strong>
            <span>{form.answer.trim() || 'Resposta correta'}</span>
          </div>

          <div className="admin-two-columns">
            <label>
              <span>Categoria</span>
              <input value={form.category} onChange={(event) => patch({ category: event.target.value })} placeholder="Ex.: Animais" />
            </label>
            <label>
              <span>Dificuldade</span>
              <select
                value={form.difficulty ?? ''}
                onChange={(event) => patch({ difficulty: event.target.value ? Number(event.target.value) : null })}
              >
                <option value="">Não definida</option>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </div>

          <label className="admin-toggle-row">
            <input type="checkbox" checked={form.active} onChange={(event) => patch({ active: event.target.checked })} />
            <span>Disponível para novas partidas</span>
          </label>

          {error && <p className="error-box">{error}</p>}

          <div className="admin-modal-actions">
            <button className="secondary-button" type="button" onClick={onCancel} disabled={loading}>Cancelar</button>
            <button className="primary-button" disabled={loading}>{loading ? 'Salvando...' : 'Salvar anagrama'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
