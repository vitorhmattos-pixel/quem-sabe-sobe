import { useEffect, useMemo, useState } from 'react'
import {
  listAdminRoundSettings,
  updateAdminRoundSetting,
  type AdminRoundSetting,
  type AdminRoundType,
} from '../../lib/admin'

const ORDER: AdminRoundType[] = ['warmup', 'image', 'multiple_choice', 'anagram', 'speed']

const META: Record<AdminRoundType, { title: string; subtitle: string; countLabel: string }> = {
  warmup: {
    title: 'Aquecimento',
    subtitle: 'Define as posições iniciais. A quantidade de itens é calculada automaticamente pelo número de jogadores.',
    countLabel: 'Quantidade automática',
  },
  image: {
    title: 'Rodada 1 — Imagens',
    subtitle: 'Imagens reveladas progressivamente e resposta oral pelo buzzer.',
    countLabel: 'Imagens por rodada',
  },
  multiple_choice: {
    title: 'Rodadas 2 e 4 — Múltipla escolha',
    subtitle: 'Configuração compartilhada pelas duas rodadas de múltipla escolha.',
    countLabel: 'Perguntas por rodada',
  },
  anagram: {
    title: 'Rodada 3 — Anagramas',
    subtitle: 'Anagramas com resposta oral e validação do host.',
    countLabel: 'Anagramas por rodada',
  },
  speed: {
    title: 'Rodada 5 — 60 segundos',
    subtitle: 'Cada jogador responde no próprio ritmo. O relógio permanece fixo em 60 segundos nesta versão.',
    countLabel: 'Máximo de perguntas disponíveis',
  },
}

export function AdminSettings() {
  const [settings, setSettings] = useState<AdminRoundSetting[]>([])
  const [drafts, setDrafts] = useState<Record<string, AdminRoundSetting>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<AdminRoundType | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const data = await listAdminRoundSettings()
      setSettings(data)
      setDrafts(Object.fromEntries(data.map((item) => [item.type, { ...item }])))
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as configurações.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const ordered = useMemo(() => ORDER.map((type) => drafts[type]).filter((item): item is AdminRoundSetting => Boolean(item)), [drafts])

  function updateDraft(type: AdminRoundType, patch: Partial<AdminRoundSetting>) {
    setDrafts((current) => ({ ...current, [type]: { ...current[type], ...patch } }))
    setSuccess(null)
  }

  async function save(type: AdminRoundType) {
    const draft = drafts[type]
    if (!draft) return
    setSaving(type)
    setError(null)
    setSuccess(null)
    try {
      const saved = await updateAdminRoundSetting(type, {
        defaultItemCount: draft.default_item_count,
        confirmAnswer: draft.confirm_answer,
        description: draft.description ?? '',
      })
      setSettings((current) => current.map((item) => item.type === type ? saved : item))
      setDrafts((current) => ({ ...current, [type]: { ...saved } }))
      setSuccess(`${META[type].title} atualizada.`)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a configuração.')
    } finally {
      setSaving(null)
    }
  }

  function reset(type: AdminRoundType) {
    const original = settings.find((item) => item.type === type)
    if (original) setDrafts((current) => ({ ...current, [type]: { ...original } }))
    setSuccess(null)
  }

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">CONFIGURAÇÃO DO JOGO</p>
          <h2>Rodadas</h2>
          <p>Ajuste quantos itens entram em cada rodada e, na múltipla escolha, se a resposta exige confirmação.</p>
        </div>
      </div>

      <section className="admin-panel admin-settings-note">
        <strong>As alterações valem apenas para novas rodadas.</strong>
        <p>Uma rodada que já foi criada mantém a configuração copiada para ela. O aquecimento continua dependendo do número de jogadores e a Rodada 5 continua com 60 segundos.</p>
      </section>

      {error && <p className="error-box">{error}</p>}
      {success && <p className="success-box">{success}</p>}

      {loading ? <p>Carregando configurações...</p> : (
        <div className="admin-settings-list">
          {ordered.map((item) => {
            const meta = META[item.type]
            const original = settings.find((candidate) => candidate.type === item.type)
            const dirty = Boolean(original) && (
              original!.default_item_count !== item.default_item_count ||
              original!.confirm_answer !== item.confirm_answer ||
              (original!.description ?? '') !== (item.description ?? '')
            )
            const fixedCount = item.type === 'warmup'
            const configurableConfirmation = item.type === 'multiple_choice'

            return (
              <article className="admin-panel admin-setting-card" key={item.type}>
                <div className="admin-setting-heading">
                  <div>
                    <h3>{meta.title}</h3>
                    <p>{meta.subtitle}</p>
                  </div>
                  <span className="admin-setting-type">{item.type}</span>
                </div>

                <div className="admin-setting-grid">
                  <label>
                    {meta.countLabel}
                    {fixedCount ? (
                      <div className="admin-fixed-value">Nº de jogadores − 1</div>
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={item.type === 'speed' ? 100 : 50}
                        value={item.default_item_count}
                        onChange={(event) => updateDraft(item.type, { default_item_count: Number(event.target.value) })}
                      />
                    )}
                  </label>

                  <label className={`admin-setting-confirm ${configurableConfirmation ? '' : 'is-fixed'}`}>
                    Confirmação da resposta
                    <span className="admin-toggle-control">
                      <input
                        type="checkbox"
                        checked={item.confirm_answer}
                        disabled={!configurableConfirmation}
                        onChange={(event) => updateDraft(item.type, { confirm_answer: event.target.checked })}
                      />
                      <span>{item.confirm_answer ? 'Exigida' : 'Não exigida'}</span>
                    </span>
                    {!configurableConfirmation && <small>Regra fixa para este tipo de rodada.</small>}
                  </label>
                </div>

                <label className="admin-setting-description">
                  Descrição administrativa
                  <textarea
                    rows={3}
                    value={item.description ?? ''}
                    onChange={(event) => updateDraft(item.type, { description: event.target.value })}
                  />
                </label>

                {item.type === 'speed' && (
                  <div className="admin-setting-fixed-rule"><strong>Duração:</strong> 60 segundos — regra fixa nesta versão.</div>
                )}

                <div className="admin-setting-actions">
                  <button className="secondary-button" disabled={!dirty || saving === item.type} onClick={() => reset(item.type)}>Descartar</button>
                  <button className="primary-button" disabled={!dirty || saving === item.type} onClick={() => void save(item.type)}>
                    {saving === item.type ? 'Salvando...' : 'Salvar alterações'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </>
  )
}
