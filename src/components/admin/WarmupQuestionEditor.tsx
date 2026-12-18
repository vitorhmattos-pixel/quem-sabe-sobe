import { useEffect, useState, type FormEvent } from 'react'
import {
  createAdminWarmupQuestion,
  updateAdminWarmupQuestion,
  type AdminWarmupQuestion,
  type AdminWarmupQuestionInput,
} from '../../lib/admin'

interface WarmupQuestionEditorProps {
  question: AdminWarmupQuestion | null
  onSaved: () => void
  onCancel: () => void
}

const EMPTY: AdminWarmupQuestionInput = {
  question: '',
  answer: '',
  category: '',
  active: true,
}

export function WarmupQuestionEditor({ question, onSaved, onCancel }: WarmupQuestionEditorProps) {
  const [form, setForm] = useState<AdminWarmupQuestionInput>(EMPTY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!question) {
      setForm(EMPTY)
      return
    }
    setForm({
      question: question.question,
      answer: question.answer,
      category: question.category ?? '',
      active: question.active,
    })
  }, [question])

  function patch(values: Partial<AdminWarmupQuestionInput>) {
    setForm((current) => ({ ...current, ...values }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      if (question) await updateAdminWarmupQuestion(question.id, form)
      else await createAdminWarmupQuestion(form)
      onSaved()
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a pergunta.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onCancel()
    }}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="warmup-question-editor-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-kicker">{question ? 'EDITAR' : 'NOVO CONTEÚDO'}</p>
            <h2 id="warmup-question-editor-title">{question ? 'Editar pergunta de aquecimento' : 'Nova pergunta de aquecimento'}</h2>
          </div>
          <button className="admin-icon-button" type="button" onClick={onCancel} aria-label="Fechar">×</button>
        </div>

        <form className="admin-editor-form" onSubmit={handleSubmit}>
          <label>
            <span>Pergunta</span>
            <textarea value={form.question} onChange={(event) => patch({ question: event.target.value })} rows={3} required />
          </label>

          <label>
            <span>Resposta correta (única)</span>
            <input value={form.answer} onChange={(event) => patch({ answer: event.target.value })} required />
          </label>
          <label>
            <span>Categoria</span>
            <input value={form.category} onChange={(event) => patch({ category: event.target.value })} placeholder="Ex.: Filmes" maxLength={100} />
          </label>
          <p className="form-help">Dificuldade: nível 1 (fácil), conforme a regra do aquecimento.</p>

          <label className="admin-toggle-row">
            <input type="checkbox" checked={form.active} onChange={(event) => patch({ active: event.target.checked })} />
            <span>Disponível para novas partidas</span>
          </label>

          {error && <p className="error-box">{error}</p>}

          <div className="admin-modal-actions">
            <button className="secondary-button" type="button" onClick={onCancel} disabled={loading}>Cancelar</button>
            <button className="primary-button" disabled={loading}>{loading ? 'Salvando...' : 'Salvar pergunta'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
