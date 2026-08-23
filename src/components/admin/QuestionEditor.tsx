import { useEffect, useState, type FormEvent } from 'react'
import {
  createAdminQuestion,
  updateAdminQuestion,
  type AdminQuestion,
  type AdminQuestionInput,
} from '../../lib/admin'

interface QuestionEditorProps {
  question: AdminQuestion | null
  onSaved: () => void
  onCancel: () => void
}

const EMPTY: AdminQuestionInput = {
  question: '',
  answerA: '',
  answerB: '',
  answerC: '',
  correctAnswer: 'A',
  category: '',
  difficulty: 1,
  active: true,
}

export function QuestionEditor({ question, onSaved, onCancel }: QuestionEditorProps) {
  const [form, setForm] = useState<AdminQuestionInput>(EMPTY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!question) {
      setForm(EMPTY)
      return
    }
    setForm({
      question: question.question,
      answerA: question.answer_a,
      answerB: question.answer_b,
      answerC: question.answer_c,
      correctAnswer: question.correct_answer,
      category: question.category ?? '',
      difficulty: question.difficulty,
      active: question.active,
    })
  }, [question])

  function patch(values: Partial<AdminQuestionInput>) {
    setForm((current) => ({ ...current, ...values }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      if (question) await updateAdminQuestion(question.id, form)
      else await createAdminQuestion(form)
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
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="question-editor-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-kicker">{question ? 'EDITAR' : 'NOVO CONTEÚDO'}</p>
            <h2 id="question-editor-title">{question ? 'Editar pergunta' : 'Nova pergunta'}</h2>
          </div>
          <button className="admin-icon-button" type="button" onClick={onCancel} aria-label="Fechar">×</button>
        </div>

        <form className="admin-editor-form" onSubmit={handleSubmit}>
          <label>
            <span>Pergunta</span>
            <textarea value={form.question} onChange={(event) => patch({ question: event.target.value })} rows={3} required />
          </label>

          <div className="admin-answer-editor">
            {(['A', 'B', 'C'] as const).map((letter) => {
              const answerValue = letter === 'A' ? form.answerA : letter === 'B' ? form.answerB : form.answerC
              const answerPatch = (value: string): Partial<AdminQuestionInput> =>
                letter === 'A' ? { answerA: value } : letter === 'B' ? { answerB: value } : { answerC: value }
              return (
                <label key={letter} className={form.correctAnswer === letter ? 'is-correct' : ''}>
                  <span className="admin-answer-label">
                    <input
                      type="radio"
                      name="correct-answer"
                      checked={form.correctAnswer === letter}
                      onChange={() => patch({ correctAnswer: letter })}
                    />
                    Alternativa {letter} {form.correctAnswer === letter && <em>· correta</em>}
                  </span>
                  <input
                    value={answerValue}
                    onChange={(event) => patch(answerPatch(event.target.value))}
                    required
                  />
                </label>
              )
            })}
          </div>

          <div className="admin-two-columns">
            <label>
              <span>Categoria</span>
              <input value={form.category} onChange={(event) => patch({ category: event.target.value })} placeholder="Ex.: Geografia" />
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
            <button className="primary-button" disabled={loading}>{loading ? 'Salvando...' : 'Salvar pergunta'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
