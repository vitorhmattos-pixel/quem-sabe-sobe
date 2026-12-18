import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { goToHost } from '../../lib/routes'
import { buildAutoFillAdditions, getAutoFillAvailability, getSubjects, kindNames, subjectKey, type Kind, type CatalogEntry as Catalog, type PlannedItem as Item } from '../../game/plannedAutoFill'
import './AdminPlans.css'

type Plan = { id: string; name: string; player_limit: number }
type RoundSetting = { type: string; default_item_count: number }
const rounds: { number: number; name: string; type: Kind }[] = [
  { number: 0, name: 'Aquecimento', type: 'warmup' },
  { number: 1, name: 'Rodada 1 — Imagens', type: 'image' },
  { number: 2, name: 'Rodada 2 — Múltipla escolha', type: 'question' },
  { number: 3, name: 'Rodada 3 — Anagramas', type: 'anagram' },
  { number: 4, name: 'Rodada 4 — Perguntas', type: 'question' },
  { number: 5, name: 'Rodada 5 — Prova final', type: 'question' },
]
export function AdminPlans() {
 const [plans,setPlans]=useState<Plan[]>([])
 const [planId,setPlanId]=useState('')
 const [name,setName]=useState('')
 const [limit,setLimit]=useState(2)
 const [round,setRound]=useState(0)
 const [expanded,setExpanded]=useState(true)
 const [search,setSearch]=useState('')
 const [category,setCategory]=useState('')
 const [autoSubjects,setAutoSubjects]=useState<string[]>([])
 const [difficulty,setDifficulty]=useState('')
 const [items,setItems]=useState<Item[]>([])
 const [catalog,setCatalog]=useState<Record<Kind,Catalog[]>>({warmup:[],question:[],image:[],anagram:[]})
 const [choice,setChoice]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [editName,setEditName]=useState('')
 const [editLimit,setEditLimit]=useState(2)
 const [replacing,setReplacing]=useState<string|null>(null)
 const [replacement,setReplacement]=useState('')
 const [notice,setNotice]=useState('')
 const [roundSettings,setRoundSettings]=useState<RoundSetting[]>([])
 const [settingsReady,setSettingsReady]=useState(false)
 const [itemsReady,setItemsReady]=useState(false)
 const [catalogReady,setCatalogReady]=useState(false)
 const current=rounds.find(r=>r.number===round)!
 const selected=items.filter(i=>i.round_number===round).sort((a,b)=>a.sequence-b.sequence)
 const used=new Set(items.map(i=>i.content_type+':'+i.content_id))
 async function loadPlans() {
  const {data,error}=await supabase.from('planned_games').select('id,name,player_limit').order('created_at',{ascending:false})
  if(error) throw error
  setPlans((data??[]) as Plan[])
 }
 async function loadItems(id:string) {
  const {data,error}=await supabase.from('planned_game_items').select('*').eq('plan_id',id)
  if(error) throw error
  setItems((data??[]) as Item[])
  setItemsReady(true)
 }
 useEffect(()=>{void (async()=>{try {
  await loadPlans()
  const settings = await supabase.from('round_type_settings').select('type,default_item_count')
  if(settings.error) throw new Error('Erro ao consultar regras das rodadas: '+settings.error.message)
  setRoundSettings(settings.data??[])
  setSettingsReady(true)
  const [q, im, an, w] = await Promise.all([
   supabase.from('questions').select('id,question,category,difficulty').eq('active',true).limit(1000),
   supabase.from('images').select('id,answer,category,difficulty').eq('active',true).limit(1000),
   supabase.from('anagrams').select('id,word,category,difficulty').eq('active',true).limit(1000),
   supabase.from('warmup_questions').select('id,question,category,difficulty').eq('active',true).limit(1000),
  ])
  if(q.error) throw new Error('Erro ao carregar perguntas: '+q.error.message)
  if(im.error) throw new Error('Erro ao carregar imagens: '+im.error.message)
  if(an.error) throw new Error('Erro ao carregar anagramas: '+an.error.message)
  if(w.error) throw new Error('Erro ao carregar aquecimento: '+w.error.message)
  setCatalog({
   warmup:(w.data??[]).map(r=>({id:r.id,title:r.question,category:r.category,difficulty:r.difficulty})),
   question:(q.data??[]).map(r=>({id:r.id,title:r.question,category:r.category,difficulty:r.difficulty})),
   image:(im.data??[]).map(r=>({id:r.id,title:r.answer,category:r.category,difficulty:r.difficulty})),
   anagram:(an.data??[]).map(r=>({id:r.id,title:r.word,category:r.category,difficulty:r.difficulty})),
  })
  setCatalogReady(true)
 }catch(e){setError(String(e))}})()},[])
 async function run(action:()=>Promise<void>) {setBusy(true);setError('');setNotice('');try{await action()}catch(e){setError(e instanceof Error?e.message:typeof e==='object'&&e!==null&&'message' in e?String(e.message):String(e))}finally{setBusy(false)}}
 async function create() {await run(async()=>{
  const {data,error}=await supabase.from('planned_games').insert({name:name.trim(),player_limit:limit}).select('id').single()
  if(error)throw error
  await loadPlans();setPlanId(data.id);setAutoSubjects([]);setEditName(name.trim());setEditLimit(limit);setChoice('');setReplacing(null);await loadItems(data.id);setName('')
 })}
 function selectPlan(id:string) {
  setPlanId(id);setAutoSubjects([]);setItemsReady(false);setItems([]);setReplacing(null);setReplacement('');setChoice('')
  const p=plans.find(p=>p.id===id)
  setEditName(p?.name??'');setEditLimit(p?.player_limit??2)
  if(id)void run(()=>loadItems(id))
 }
 async function saveDetails() {if(!planId||!editName.trim())return;await run(async()=>{
  const {error}=await supabase.from('planned_games').update({name:editName.trim(),player_limit:editLimit,updated_at:new Date().toISOString()}).eq('id',planId)
  if(error)throw error
  await loadPlans();setNotice('Dados da partida salvos.')
 })}
 async function replaceItem(id:string) {if(!replacement||!planId)return;await run(async()=>{
  const existing=items.find(i=>i.id===id)
  if(!existing)throw new Error('Item não encontrado')
  const expectedType=rounds.find(r=>r.number===existing.round_number)!.type
  if(used.has(expectedType+':'+replacement))throw new Error('Este conteúdo já foi selecionado nesta partida')
  const {error}=await supabase.from('planned_game_items').update({content_type:expectedType,content_id:replacement}).eq('id',id)
  if(error)throw error
  await loadItems(planId);setReplacing(null);setReplacement('');setNotice('Item substituído.')
 })}
 async function moveItem(id:string,direction:-1|1) {if(!planId)return;await run(async()=>{
  const index=selected.findIndex(i=>i.id===id),other=selected[index+direction]
  if(index<0||!other)return
  const current=selected[index]
  // A sequência temporária evita violar UNIQUE(plan_id,round_number,sequence).
  const temporary=Math.max(1000000,...selected.map(i=>i.sequence))+1
  async function setSequence(itemId:string,sequence:number){
   const {error}=await supabase.from('planned_game_items').update({sequence}).eq('id',itemId)
   if(error)throw error
  }
  await setSequence(current.id,temporary)
  try {await setSequence(other.id,current.sequence);await setSequence(current.id,other.sequence)}
  catch(e){await setSequence(current.id,current.sequence).catch(()=>{});throw e}
  await loadItems(planId)
 })}
 async function add() {if(!planId||!choice)return;await run(async()=>{
  let seq=1
  while(selected.some(i=>i.sequence===seq))seq++
  const {error}=await supabase.from('planned_game_items').insert({plan_id:planId,round_number:round,content_type:current.type,content_id:choice,sequence:seq})
  if(error)throw error
  setChoice('');await loadItems(planId)
 })}
 async function remove(id:string) {await run(async()=>{
  const {error}=await supabase.from('planned_game_items').delete().eq('id',id)
  if(error)throw error
  await loadItems(planId)
 })}
 async function duplicate() {if(!planId)return;await run(async()=>{
  if(legacyWarmup.length)throw new Error('Substitua os itens antigos do aquecimento antes de duplicar.')
  const original=plans.find(p=>p.id===planId)!
  const {data,error}=await supabase.from('planned_games').insert({name:original.name+' (cópia)',player_limit:original.player_limit}).select('id').single()
  if(error)throw error
  if(items.length){const {error:e}=await supabase.from('planned_game_items').insert(items.map(({round_number,content_type,content_id,sequence})=>({plan_id:data.id,round_number,content_type,content_id,sequence})));if(e)throw e}
  await loadPlans();setPlanId(data.id);setAutoSubjects([]);setEditName(original.name+' (cópia)');setEditLimit(original.player_limit);await loadItems(data.id)
 })}
 function requiredCount(n:number) {
  if(n===0)return editLimit-1
  const type=n===1?'image':n===3?'anagram':n===5?'speed':'multiple_choice'
  return roundSettings.find(s=>s.type===type)?.default_item_count ?? 0
 }
 const legacyWarmup=items.filter(i=>i.round_number===0&&i.content_type!=='warmup')
 const roundProgress=rounds.map(r=>({number:r.number,name:r.name,have:items.filter(i=>i.round_number===r.number).length,need:requiredCount(r.number),legacy:r.number===0?legacyWarmup.length:0}))
 const missingRounds=roundProgress.filter(r=>r.need<1||r.have!==r.need||r.legacy>0)
 const detailsDirty=!!planId && plans.some(p=>p.id===planId&&(p.name!==editName.trim()||p.player_limit!==editLimit))
 const canLaunch=catalogReady&&itemsReady&&settingsReady&&!detailsDirty&&missingRounds.length===0
 const subjectOptions=getSubjects(catalog)
 const subjectFilter=new Set(autoSubjects)
 const requirements=rounds.map(r=>({...r,need:requiredCount(r.number)}))
 const autoAvailability=getAutoFillAvailability(requirements,catalog,items,subjectFilter)
 const autoShortage=autoAvailability.filter(g=>g.available<g.need)
 const outsideFilter=autoSubjects.length?items.filter(i=>{
  const existing=catalog[i.content_type].find(c=>c.id===i.content_id)
  return existing&&!subjectFilter.has(subjectKey(existing.category))
 }).length:0
 function toggleAutoSubject(key:string) {
  setAutoSubjects(current=>current.includes(key)?current.filter(value=>value!==key):[...current,key])
 }
 async function autoComplete() {if(!planId||!itemsReady||!settingsReady||!catalogReady)return;await run(async()=>{
  if(legacyWarmup.length)throw new Error('Substitua ou remova as perguntas antigas do aquecimento antes de preencher automaticamente.')
  // Preserve manually selected items. Reject overfilled rounds rather than deleting choices.
  const excess=roundProgress.filter(r=>r.have>r.need)
  if(excess.length)throw new Error('Antes do preenchimento automático, remova os itens excedentes: '+excess.map(r=>`${r.name} (${r.have}/${r.need})`).join('; '))
  const invalid=roundProgress.filter(r=>r.need<1)
  if(invalid.length)throw new Error('Não foi possível consultar as quantidades exigidas: '+invalid.map(r=>r.name).join(', '))
  const additions=buildAutoFillAdditions(planId,requirements,catalog,items,subjectFilter)
  if(!additions.length){setNotice('Todas as rodadas já estão completas.');return}
  // Insert in a single request. The database validates uniqueness and item types.
  const {error}=await supabase.from('planned_game_items').insert(additions)
  if(error)throw new Error('Não foi possível salvar os itens automáticos: '+error.message)
  await loadItems(planId)
  const subjectsLabel=autoSubjects.length?subjectOptions.filter(option=>subjectFilter.has(option.key)).map(option=>option.label).join(', '):'todos os assuntos'
  setNotice(`${additions.length} item(ns) adicionado(s) — ${subjectsLabel}. Revise as rodadas antes de iniciar a partida.`)
 })}
 async function launchPlan() {if(!planId)return;await run(async()=>{
  if(!canLaunch)throw new Error('Configuração incompleta ou regras ainda não carregadas: '+missingRounds.map(r=>`${r.name}: ${r.have}/${r.need}`).join('; '))

  const {data,error}=await supabase.rpc('create_planned_game',{p_plan_id:planId})
  if(error)throw error
  if(!data?.code)throw new Error('A partida não retornou um código.')
  goToHost(data.code)
 })}
 async function deletePlan() {if(!planId||!window.confirm('Excluir esta configuração?'))return;await run(async()=>{
  const {error}=await supabase.from('planned_games').delete().eq('id',planId)
  if(error)throw error
  selectPlan('');await loadPlans()
 })}
 function titleOf(i:Item){return catalog[i.content_type].find(c=>c.id===i.content_id)?.title??i.content_id}
 const available=catalog[current.type].filter(c=>!used.has(current.type+':'+c.id))
 const filtered=available.filter(c=>(!search||`${c.title} ${c.category??''}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()))&&(!category||c.category===category)&&(!difficulty||String(c.difficulty)===difficulty))
 const categories=[...new Set(available.map(c=>c.category).filter((c):c is string=>!!c))].sort()
 const levels=[...new Set(available.map(c=>c.difficulty).filter((d):d is number=>d!==null))].sort((a,b)=>a-b)
 const ready=catalogReady&&itemsReady&&settingsReady
 return <div className="qss-plans">
 <header className="qp-heading"><span className="qp-eyebrow">ADMINISTRAÇÃO / PLANEJAMENTO</span><h1>Partidas planejadas</h1><p>Prepare, revise e organize os conteúdos antes de jogar.</p></header>
 {error&&<p role="alert" className="error-box">{error}</p>}{notice&&<p role="status" className="qp-notice">{notice}</p>}
 <div className="qp-layout"><aside className="qp-side">
 <section className="qp-panel"><h2>Minhas partidas <small>{plans.length}</small></h2><div className="qp-plan-list">{plans.map(p=><button key={p.id} disabled={busy} className={'qp-plan '+(p.id===planId?'active':'')} onClick={()=>selectPlan(p.id)}><strong>{p.name}</strong><small>{p.player_limit} jogadores</small></button>)}{!plans.length&&<p>Nenhuma configuração salva.</p>}</div></section>
 <section className="qp-panel"><h2>Nova partida</h2><label>Nome<input placeholder="Ex.: Noite de jogos" value={name} onChange={e=>setName(e.target.value)}/></label><label>Jogadores<select value={limit} onChange={e=>setLimit(Number(e.target.value))}>{[2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label><button className="qp-primary" disabled={busy||!name.trim()} onClick={()=>void create()}>+ Criar partida</button></section></aside>
 <main className="qp-main">{!planId?<section className="qp-panel qp-empty"><h2>Selecione uma partida</h2><p>Escolha uma configuração ao lado ou crie uma nova.</p></section>:<>
 <section className="qp-panel"><div className="qp-top"><div><span className="qp-eyebrow">CONFIGURAÇÃO</span><h2>{plans.find(p=>p.id===planId)?.name??editName}</h2></div><span className={'qp-status '+(canLaunch?'ok':'')}>{!ready?'Carregando':canLaunch?'Pronta para jogar':'Em preparação'}</span></div>
 <div className="qp-fields"><label>Nome<input value={editName} maxLength={120} onChange={e=>setEditName(e.target.value)}/></label><label>Jogadores<select value={editLimit} onChange={e=>setEditLimit(Number(e.target.value))}>{[2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label><button disabled={busy||!editName.trim()||!detailsDirty} onClick={()=>void saveDetails()}>Salvar dados</button></div>
 <div className="qp-stats"><div><small>Jogadores</small><strong>{editLimit}</strong></div><div><small>Conteúdos</small><strong>{items.length}/{roundProgress.reduce((a,r)=>a+r.need,0)}</strong></div><div><small>Etapas completas</small><strong>{ready?6-missingRounds.length:0}/6</strong></div></div></section>
 <section className="qp-panel"><div className="qp-top"><div><h2>Configuração das rodadas</h2><p>Abra uma etapa para revisar seus conteúdos.</p></div></div>
 <div className="qp-autofill" aria-labelledby="qp-autofill-title">
  <div className="qp-top">
   <div><h3 id="qp-autofill-title">Preenchimento automático</h3><p>Selecione os assuntos dos novos itens de todas as rodadas.</p></div>
   <button className="qp-primary" disabled={busy||!ready||detailsDirty||legacyWarmup.length>0} onClick={()=>void autoComplete()}>Completar automaticamente</button>
  </div>
  <div className="qp-subjects" role="group" aria-label="Assuntos para preenchimento automático">
   <button type="button" className={'qp-subject '+(!autoSubjects.length?'active':'')} aria-pressed={!autoSubjects.length} disabled={busy||!catalogReady} onClick={()=>setAutoSubjects([])}>Todos os assuntos</button>
   {subjectOptions.map(option=><button type="button" key={option.key} className={'qp-subject '+(subjectFilter.has(option.key)?'active':'')} aria-pressed={subjectFilter.has(option.key)} disabled={busy||!catalogReady} onClick={()=>toggleAutoSubject(option.key)}>{subjectFilter.has(option.key)?'✓ ':''}{option.label}</button>)}
  </div>
  <p className="qp-auto-hint">{autoSubjects.length?`${autoSubjects.length} assunto(s) selecionado(s).`:'Nenhum filtro de assunto aplicado.'} Os itens já selecionados serão mantidos{outsideFilter>0?`, inclusive ${outsideFilter} fora do filtro`:''}.</p>
  {ready&&autoAvailability.length>0&&<div className="qp-auto-availability" aria-label="Disponibilidade por tipo de conteúdo">
   {autoAvailability.map(group=><div key={group.type} className={'qp-auto-count '+(group.available<group.need?'short':'')}><span>{kindNames[group.type]}</span><strong>{group.available} disponíveis / {group.need} necessários</strong></div>)}
  </div>}
  {ready&&autoShortage.length>0&&<p className="qp-auto-warning" role="status">Conteúdo insuficiente para completar todas as rodadas{autoSubjects.length?' com os assuntos selecionados':''}. {autoSubjects.length?'Amplie o filtro':'Cadastre mais conteúdo'} ou complete manualmente.</p>}
 </div>
 {!ready&&<p role="status">Carregando conteúdos e regras...</p>}
 {legacyWarmup.length>0&&<p className="error-box">O aquecimento tem {legacyWarmup.length} pergunta(s) do catálogo antigo. Use Substituir para selecionar perguntas de resposta única ou Remover para escolher novos itens. As demais rodadas permanecem intactas.</p>}
 {roundProgress.map(r=><div className="qp-round" key={r.number}><button className="qp-round-head" disabled={busy} aria-expanded={expanded&&round===r.number} onClick={()=>{setExpanded(round!==r.number||!expanded);setRound(r.number);setChoice('');setReplacing(null);setSearch('');setCategory('');setDifficulty('')}}><span className="qp-number">{String(r.number).padStart(2,'0')}</span><span className="qp-round-title"><strong>{r.name}</strong><small>{!ready||r.need<1?'Carregando regra':r.legacy>0?'Substituir perguntas antigas':r.have===r.need?'Completa':r.have<r.need?`Faltam ${r.need-r.have}`:`Remova ${r.have-r.need}`}</small></span><span className={r.have===r.need&&r.need>0&&!r.legacy?'qp-good':''}>{r.have}/{r.need}</span><span>{expanded&&round===r.number?'▴':'▾'}</span></button><div className="qp-progress"><span className={r.have>r.need?'excess':''} style={{width:`${r.need?Math.min(100,100*r.have/r.need):0}%`}}/></div>
 {expanded&&round===r.number&&<div className="qp-round-body"><h3>Itens selecionados</h3>{!selected.length&&<p>Nenhum item selecionado.</p>}<ol className="qp-items">{selected.map((i,index)=><li key={i.id}><div className="qp-item"><span className="qp-index">{index+1}</span><div className="qp-item-title"><strong>{titleOf(i)}</strong><small>{i.round_number===0&&i.content_type!=='warmup'?'Catálogo antigo — substituir':catalog[i.content_type].find(c=>c.id===i.content_id)?.category??'Sem categoria'}</small></div><div className="qp-actions"><button disabled={busy||index===0} onClick={()=>void moveItem(i.id,-1)} aria-label={'Subir '+titleOf(i)}>↑</button><button disabled={busy||index===selected.length-1} onClick={()=>void moveItem(i.id,1)} aria-label={'Descer '+titleOf(i)}>↓</button><button disabled={busy} onClick={()=>{setReplacing(replacing===i.id?null:i.id);setReplacement('')}}>Substituir</button><button className="qp-danger" disabled={busy} onClick={()=>void remove(i.id)}>Remover</button></div></div>
 {replacing===i.id&&<div className="qp-replace"><label>Novo conteúdo<select value={replacement} onChange={e=>setReplacement(e.target.value)}><option value="">Selecione um substituto</option>{available.map(c=><option key={c.id} value={c.id}>{c.title} — {c.category??'Sem categoria'} — Nível {c.difficulty??'?'}</option>)}</select></label><button disabled={busy||!replacement} onClick={()=>void replaceItem(i.id)}>Confirmar</button><button disabled={busy} onClick={()=>setReplacing(null)}>Cancelar</button></div>}</li>)}</ol>
 <div className="qp-catalog"><h3>Adicionar do catálogo <small>{filtered.length} disponíveis</small></h3><div className="qp-filters"><input aria-label="Buscar conteúdo" placeholder="Buscar conteúdo..." value={search} onChange={e=>{setSearch(e.target.value);setChoice('')}}/><select aria-label="Categoria" value={category} onChange={e=>{setCategory(e.target.value);setChoice('')}}><option value="">Todas as categorias</option>{categories.map(c=><option key={c}>{c}</option>)}</select><select aria-label="Dificuldade" value={difficulty} onChange={e=>{setDifficulty(e.target.value);setChoice('')}}><option value="">Todos os níveis</option>{levels.map(d=><option key={d} value={d}>Nível {d}</option>)}</select></div><div className="qp-add"><select aria-label="Adicionar item" value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Selecione um conteúdo</option>{filtered.map(c=><option key={c.id} value={c.id}>{c.title} — {c.category??'Sem categoria'} — Nível {c.difficulty??'?'}</option>)}</select><button disabled={busy||!choice} onClick={()=>void add()}>+ Adicionar</button></div></div></div>}</div>)}
 <p className="qp-help">Os itens são salvos imediatamente. Não é permitido repetir o mesmo conteúdo na partida.</p></section>
 <footer className="qp-panel qp-footer"><div><button disabled={busy||!ready||detailsDirty||legacyWarmup.length>0} onClick={()=>void duplicate()}>Duplicar</button> <button className="qp-danger" disabled={busy} onClick={()=>void deletePlan()}>Excluir</button></div><div><small>{detailsDirty?'Salve os dados da partida antes de iniciar.':canLaunch?'Tudo pronto para jogar.':'Complete todas as etapas para iniciar.'}</small><button className="qp-primary" disabled={busy||!canLaunch} onClick={()=>void launchPlan()}>▶ Iniciar partida</button></div></footer>
 </>}</main></div></div>
}
