import { describe, expect, it } from 'vitest'
import { buildAutoFillAdditions, getAutoFillAvailability, getSubjects, subjectKey, type Kind, type CatalogEntry, type PlannedItem, type RoundRequirement } from './plannedAutoFill'

const entry = (id: string, category: string | null): CatalogEntry => ({ id, title: id, category, difficulty: 1 })
const catalog: Record<Kind, CatalogEntry[]> = {
  warmup: [entry('w1','Filmes'), entry('w2','Música'), entry('w3',null)],
  image: [entry('i1','Filmes'), entry('i2','Séries')],
  question: [entry('q1','Filmes'), entry('q2',' filmes '), entry('q3','Música'), entry('q4','Séries'), entry('q5',null)],
  anagram: [entry('a1','Filmes'), entry('a2','Música')],
}
const rounds: RoundRequirement[] = [
  { number: 0, name: 'Aquecimento', type: 'warmup', need: 1 },
  { number: 1, name: 'Imagens', type: 'image', need: 1 },
  { number: 2, name: 'Múltipla escolha', type: 'question', need: 1 },
  { number: 3, name: 'Anagramas', type: 'anagram', need: 1 },
  { number: 4, name: 'Perguntas', type: 'question', need: 1 },
  { number: 5, name: 'Final', type: 'question', need: 1 },
]
const planId='p'
const selected = (content_type: Kind, content_id: string, round_number: number, sequence=1): PlannedItem =>
  ({ id: 'existing-'+content_id, plan_id:planId, round_number, content_type, content_id, sequence })
const themes = (...categories: string[]) => new Set(categories.map(subjectKey))
const lookup = (row: {content_type: Kind; content_id:string}) => catalog[row.content_type].find(c=>c.id===row.content_id)!

describe('planned auto-fill subject filter', () => {
  it('lists categorized subjects across all four catalogs without duplicate case/space variants', () => {
    expect(getSubjects(catalog)).toEqual([
      {key:'filmes',label:'Filmes'}, {key:'música',label:'Música'}, {key:'séries',label:'Séries'},
    ])
  })
  it('filters all rounds by multiple selected subjects and never repeats a question', () => {
    const filter=themes('Filmes','Música')
    const additions=buildAutoFillAdditions(planId,rounds,catalog,[],filter,()=>0)
    expect(additions).toHaveLength(6)
    expect(additions.every(row=>filter.has(subjectKey(lookup(row).category)))).toBe(true)
    expect(additions.map(row=>row.round_number)).toEqual([0,1,2,3,4,5])
    expect(new Set(additions.map(row=>row.content_type+':'+row.content_id)).size).toBe(6)
  })
  it('retains manual selections outside the filter and calculates only missing slots', () => {
    const items=[selected('question','q4',2),selected('warmup','w3',0)]
    const before=structuredClone(items)
    const additions=buildAutoFillAdditions(planId,rounds,catalog,items,themes('Filmes'),()=>0)
    expect(items).toEqual(before)
    expect(additions.map(row=>row.round_number)).toEqual([1,3,4,5])
    expect(additions.every(row=>subjectKey(lookup(row).category)==='filmes')).toBe(true)
    expect(additions.some(row=>row.content_id==='q4'||row.content_id==='w3')).toBe(false)
  })
  it('counts shared questions across rounds together and rejects insufficient content before insertion', () => {
    const filter=themes('Filmes')
    expect(getAutoFillAvailability(rounds,catalog,[],filter).find(g=>g.type==='question'))
      .toEqual({type:'question',need:3,available:2})
    expect(()=>buildAutoFillAdditions(planId,rounds,catalog,[],filter)).toThrow(/Perguntas.*faltam 3, há 2 disponíveis/)
  })
  it('reports insufficiency in several types even if the same category is absent in a catalog', () => {
    expect(()=>buildAutoFillAdditions(planId,rounds,catalog,[],themes('Séries'))).toThrow(/Aquecimento.*há 0 disponíveis.*Anagramas.*há 0 disponíveis/)
  })
  it('uses all active catalog items, including uncategorized items, when no subjects are selected', () => {
    const items=[selected('warmup','w1',0,1),selected('warmup','w2',0,2)]
    const [addition]=buildAutoFillAdditions(planId,[{...rounds[0],need:3}],catalog,items,themes(),()=>0)
    expect(addition).toMatchObject({content_type:'warmup',content_id:'w3',sequence:3})
  })
  it('fills vacant sequence numbers and does not reuse a selected ID in another round', () => {
    const items=[selected('question','q1',2,2),selected('question','q2',4,1)]
    const changes=buildAutoFillAdditions(planId,[{...rounds[2],need:2},rounds[4],rounds[5]],catalog,items,themes('Música','Séries'),()=>0)
    expect(changes.map(row=>[row.round_number,row.sequence])).toEqual([[2,1],[5,1]])
    expect(changes.map(row=>row.content_id).sort()).toEqual(['q3','q4'])
  })
  it('does not add anything to a completed plan even if it has content outside the filter', () => {
    const items=[selected('warmup','w1',0)]
    expect(buildAutoFillAdditions(planId,[rounds[0]],catalog,items,themes('Música'))).toEqual([])
  })
})
