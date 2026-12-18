export type Kind = 'warmup' | 'question' | 'image' | 'anagram'
export type CatalogEntry = { id: string; title: string; category: string | null; difficulty: number | null }
export type PlannedItem = { id: string; plan_id: string; round_number: number; content_type: Kind; content_id: string; sequence: number }
export type PlannedAddition = Omit<PlannedItem, 'id'>
export type RoundRequirement = { number: number; name: string; type: Kind; need: number }

export const kindNames: Record<Kind, string> = {
  warmup: 'Aquecimento',
  question: 'Perguntas (rodadas 2, 4 e 5)',
  image: 'Imagens',
  anagram: 'Anagramas',
}

export function subjectKey(category: string | null): string {
  return (category ?? '').trim().normalize('NFC').toLocaleLowerCase('pt-BR')
}

export function getSubjects(catalog: Record<Kind, CatalogEntry[]>) {
  const subjects = new Map<string, string>()
  for (const entries of Object.values(catalog)) {
    for (const entry of entries) {
      const key = subjectKey(entry.category)
      if (key && !subjects.has(key)) subjects.set(key, entry.category!.trim())
    }
  }
  return [...subjects].map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
}

function isEligible(entry: CatalogEntry, type: Kind, reserved: Set<string>, subjects: ReadonlySet<string>) {
  return !reserved.has(type + ':' + entry.id) && (subjects.size === 0 || subjects.has(subjectKey(entry.category)))
}

export function getAutoFillAvailability(
  rounds: RoundRequirement[], catalog: Record<Kind, CatalogEntry[]>, items: PlannedItem[], subjects: ReadonlySet<string>,
) {
  const reserved = new Set(items.map(i => i.content_type + ':' + i.content_id))
  const grouped = new Map<Kind, number>()
  for (const round of rounds) {
    const missing = Math.max(0, round.need - items.filter(item => item.round_number === round.number).length)
    if (missing) grouped.set(round.type, (grouped.get(round.type) ?? 0) + missing)
  }
  return [...grouped].map(([type, need]) => ({
    type,
    need,
    available: new Set(catalog[type].filter(c => isEligible(c, type, reserved, subjects)).map(c => c.id)).size,
  }))
}

export function buildAutoFillAdditions(
  planId: string, rounds: RoundRequirement[], catalog: Record<Kind, CatalogEntry[]>,
  items: PlannedItem[], subjects: ReadonlySet<string>, random: () => number = Math.random,
): PlannedAddition[] {
  const availability = getAutoFillAvailability(rounds, catalog, items, subjects)
  const shortage = availability.filter(group => group.need > group.available)
  if (shortage.length) {
    const hint = subjects.size ? ' Selecione outros assuntos ou complete manualmente.' : ' Cadastre mais itens ou complete manualmente.'
    throw new Error('Conteúdo insuficiente: ' + shortage.map(g => `${kindNames[g.type]} — faltam ${g.need}, há ${g.available} disponíveis`).join('; ') + '.' + hint + ' Nenhuma alteração foi realizada.')
  }
  const reserved = new Set(items.map(i => i.content_type + ':' + i.content_id))
  const additions: PlannedAddition[] = []
  for (const round of rounds) {
    const existing = items.filter(i => i.round_number === round.number)
    const need = round.need - existing.length
    if (need <= 0) continue
    const eligible = [...new Map(catalog[round.type].filter(c => isEligible(c, round.type, reserved, subjects)).map(c => [c.id, c])).values()]
    for (let i = eligible.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[eligible[i], eligible[j]] = [eligible[j], eligible[i]]
    }
    let sequence = 0
    const occupied = new Set(existing.map(i => i.sequence))
    for (const c of eligible.slice(0, need)) {
      reserved.add(round.type + ':' + c.id)
      do { sequence++ } while (occupied.has(sequence))
      additions.push({ plan_id: planId, round_number: round.number, content_type: round.type, content_id: c.id, sequence })
    }
  }
  return additions
}
