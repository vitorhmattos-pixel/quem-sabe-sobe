import { useEffect, useMemo, useState } from 'react'
import {
  createAdminImage,
  getAdminImagePublicUrl,
  updateAdminImage,
  type AdminImage,
  type AdminImageInput,
} from '../../lib/admin'

interface ImageEditorProps {
  image: AdminImage | null
  onCancel: () => void
  onSaved: () => void
}

export function ImageEditor({ image, onCancel, onSaved }: ImageEditorProps) {
  const [answer, setAnswer] = useState(image?.answer ?? '')
  const [category, setCategory] = useState(image?.category ?? '')
  const [difficulty, setDifficulty] = useState(image?.difficulty ? String(image.difficulty) : '')
  const [active, setActive] = useState(image?.active ?? true)
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const localPreview = useMemo(() => file ? URL.createObjectURL(file) : null, [file])
  const previewUrl = localPreview ?? (image ? getAdminImagePublicUrl(image.storage_path) : null)

  useEffect(() => () => {
    if (localPreview) URL.revokeObjectURL(localPreview)
  }, [localPreview])

  async function handleSave() {
    setSaving(true)
    setError(null)
    const input: AdminImageInput = {
      answer,
      category,
      difficulty: difficulty ? Number(difficulty) : null,
      active,
      file,
    }

    try {
      if (image) await updateAdminImage(image.id, input, image.storage_path)
      else await createAdminImage(input)
      onSaved()
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a imagem.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onCancel()
    }}>
      <section className="admin-modal admin-image-modal" role="dialog" aria-modal="true" aria-labelledby="image-editor-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-kicker">RODADA 1</p>
            <h2 id="image-editor-title">{image ? 'Editar imagem' : 'Nova imagem'}</h2>
          </div>
          <button className="admin-icon-button" disabled={saving} onClick={onCancel} aria-label="Fechar">×</button>
        </div>

        <div className="admin-editor-form">
          <label>
            Arquivo da imagem
            <input
              type="file"
              accept="image/*"
              disabled={saving}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <small className="admin-field-help">
              {image ? 'Escolha um arquivo apenas se quiser substituir a imagem atual.' : 'Obrigatório. JPG, PNG, WebP e outros formatos de imagem; máximo de 8 MB.'}
            </small>
          </label>

          <div className="admin-image-editor-preview">
            {previewUrl ? <img src={previewUrl} alt="Prévia do conteúdo" /> : <span>Selecione uma imagem para visualizar a prévia.</span>}
          </div>

          <label>
            Resposta correta
            <input value={answer} maxLength={200} onChange={(event) => setAnswer(event.target.value)} placeholder="Ex.: Cristo Redentor" />
          </label>

          <div className="admin-two-columns">
            <label>
              Categoria
              <input value={category} maxLength={100} onChange={(event) => setCategory(event.target.value)} placeholder="Ex.: Lugares" />
            </label>
            <label>
              Dificuldade
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                <option value="">Sem dificuldade</option>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </div>

          <label className="admin-toggle-row">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
            Conteúdo ativo e disponível para novas partidas
          </label>

          {image && <div className="admin-storage-path"><small>Storage</small><code>{image.storage_path}</code></div>}
          {error && <p className="error-box">{error}</p>}

          <div className="admin-modal-actions">
            <button className="secondary-button" disabled={saving} onClick={onCancel}>Cancelar</button>
            <button className="primary-button" disabled={saving || !answer.trim() || (!image && !file)} onClick={() => void handleSave()}>{saving ? 'Salvando...' : 'Salvar'}</button>
          </div>
        </div>
      </section>
    </div>
  )
}
