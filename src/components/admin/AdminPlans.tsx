import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { goToHost } from '../../lib/routes'

type Plan = { id: string; name: string; player_limit: number }
type Kind = 'question' | 'image' | 'anagram'
type Item = { id: string; plan_id: string; round_number: number; content_type: Kind; content_id: string; sequence: number }
type RoundSetting = { type: string; default_item_count: number }
type Catalog = { id: string; title: string; category: string | null; difficulty: number | null }
const rounds: { number: number; name: string; type: Kind }[] = [
  { number: 0, name: 'Aquecimento', type: 'question' },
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
 const [items,setItems]=useState<Item[]>([])
 const [catalog,setCatalog]=useState<Record<Kind,Catalog[]>>({question:[],image:[],anagram:[]})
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
  const [q, im, an] = await Promise.all([
   supabase.from('questions').select('id,question,category,difficulty').eq('active',true).limit(1000),
   supabase.from('images').select('id,answer,category,difficulty').eq('active',true).limit(1000),
   supabase.from('anagrams').select('id,word,category,difficulty').eq('active',true).limit(1000),
  ])
  if(q.error) throw new Error('Erro ao carregar perguntas: '+q.error.message)
  if(im.error) throw new Error('Erro ao carregar imagens: '+im.error.message)
  if(an.error) throw new Error('Erro ao carregar anagramas: '+an.error.message)
  setCatalog({
   question:(q.data??[]).map(r=>({id:r.id,title:r.question,category:r.category,difficulty:r.difficulty})),
   image:(im.data??[]).map(r=>({id:r.id,title:r.answer,category:r.category,difficulty:r.difficulty})),
   anagram:(an.data??[]).map(r=>({id:r.id,title:r.word,category:r.category,difficulty:r.difficulty})),
  })
 }catch(e){setError(String(e))}})()},[])
 async function run(action:()=>Promise<void>) {setBusy(true);setError('');setNotice('');try{await action()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 async function create() {await run(async()=>{
  const {data,error}=await supabase.from('planned_games').insert({name:name.trim(),player_limit:limit}).select('id').single()
  if(error)throw error
  await loadPlans();selectPlan(data.id);setName('')
 })}
 function selectPlan(id:string) {
  setPlanId(id);setItemsReady(false);setItems([]);setReplacing(null);setReplacement('');setChoice('')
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
  if(used.has(existing.content_type+':'+replacement))throw new Error('Este conteúdo já foi selecionado nesta partida')
  const {error}=await supabase.from('planned_game_items').update({content_id:replacement}).eq('id',id)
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
  const seq=selected.length?Math.max(...selected.map(i=>i.sequence))+1:1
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
  const original=plans.find(p=>p.id===planId)!
  const {data,error}=await supabase.from('planned_games').insert({name:original.name+' (cópia)',player_limit:original.player_limit}).select('id').single()
  if(error)throw error
  if(items.length){const {error:e}=await supabase.from('planned_game_items').insert(items.map(({round_number,content_type,content_id,sequence})=>({plan_id:data.id,round_number,content_type,content_id,sequence})));if(e)throw e}
  await loadPlans();setPlanId(data.id);setEditName(original.name+' (cópia)');setEditLimit(original.player_limit);await loadItems(data.id)
 })}
 function requiredCount(n:number) {
  if(n===0)return editLimit-1
  const type=n===1?'image':n===3?'anagram':n===5?'speed':'multiple_choice'
  return roundSettings.find(s=>s.type===type)?.default_item_count ?? 0
 }
 const roundProgress=rounds.map(r=>({number:r.number,name:r.name,have:items.filter(i=>i.round_number===r.number).length,need:requiredCount(r.number)}))
 const missingRounds=roundProgress.filter(r=>r.need<1||r.have!==r.need)
 const canLaunch=itemsReady&&settingsReady&&missingRounds.length===0
 async function autoComplete() {if(!planId||!itemsReady||!settingsReady)return;await run(async()=>{
  // Preserve manually selected items. Reject overfilled rounds rather than deleting choices.
  const excess=roundProgress.filter(r=>r.have>r.need)
  if(excess.length)throw new Error('Antes do preenchimento automático, remova os itens excedentes: '+excess.map(r=>`${r.name} (${r.have}/${r.need})`).join('; '))
  const invalid=roundProgress.filter(r=>r.need<1)
  if(invalid.length)throw new Error('Não foi possível consultar as quantidades exigidas: '+invalid.map(r=>r.name).join(', '))
  const reserved=new Set(items.map(i=>i.content_type+':'+i.content_id))
  const additions:{plan_id:string;round_number:number;content_type:Kind;content_id:string;sequence:number}[]=[]
  for(const r of rounds){
   const existing=items.filter(i=>i.round_number===r.number)
   const need=requiredCount(r.number)-existing.length
   if(need<=0)continue
   const eligible=catalog[r.type].filter(c=>!reserved.has(r.type+':'+c.id))
   if(eligible.length<need)throw new Error(`Conteúdo insuficiente para ${r.name}: faltam ${need}, mas há apenas ${eligible.length} itens disponíveis sem repetição. Nenhuma alteração foi realizada.`)
   // Shuffle only the eligible pool, without modifying catalog or existing choices.
   for(let i=eligible.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[eligible[i],eligible[j]]=[eligible[j],eligible[i]]}
   let sequence=existing.length?Math.max(...existing.map(i=>i.sequence)):0
   for(const c of eligible.slice(0,need)){
    reserved.add(r.type+':'+c.id)
    additions.push({plan_id:planId,round_number:r.number,content_type:r.type,content_id:c.id,sequence:++sequence})
   }
  }
  if(!additions.length){setNotice('Todas as rodadas já estão completas.');return}
  // Insert in a single request. The database validates uniqueness and item types.
  const {error}=await supabase.from('planned_game_items').insert(additions)
  if(error)throw new Error('Não foi possível salvar os itens automáticos: '+error.message)
  await loadItems(planId)
  setNotice(`${additions.length} item(ns) adicionado(s). Revise as rodadas antes de iniciar a partida.`)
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
 return <div><h1>Partidas planejadas</h1><p>Configure o conteúdo antecipadamente. Escolha os itens de cada rodada e inicie uma partida usando a configuração salva.</p>
 {error&&<p role="alert" className="error-box">{error}</p>}{notice&&<p role="status">{notice}</p>}
 <section className="game-card"><h2>Criar configuração</h2><input aria-label="Nome da partida" placeholder="Nome da partida" value={name} onChange={e=>setName(e.target.value)}/>
 <label> Jogadores <select value={limit} onChange={e=>setLimit(Number(e.target.value))}>{[2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label>
 <button disabled={busy||!name.trim()} onClick={()=>void create()}>Criar</button></section>
 <section className="game-card"><h2>Configurações salvas</h2><select aria-label="Selecionar configuração" value={planId} onChange={e=>selectPlan(e.target.value)}><option value="">Selecione uma configuração</option>{plans.map(p=><option key={p.id} value={p.id}>{p.name} ({p.player_limit} jogadores)</option>)}</select>
 {planId&&<>{(!itemsReady||!settingsReady)&&<p role="status">Carregando configuração e regras das rodadas...</p>}{itemsReady&&settingsReady&&<div className="game-card"><h3>Validação da partida</h3><ul>{roundProgress.map(r=><li key={r.number}>{r.name}: <strong>{r.have} / {r.need}</strong> — {r.need<1?'Regra indisponível':r.have===r.need?'Pronta':r.have<r.need?`Faltam ${r.need-r.have}`:`Remova ${r.have-r.need}`}</li>)}</ul>{missingRounds.length>0&&<p role="alert" className="error-box">Complete as rodadas antes de iniciar.</p>}</div>}<button disabled={busy||!itemsReady||!settingsReady} onClick={()=>void autoComplete()}>Completar todas as rodadas automaticamente</button> <button className="primary-button" disabled={busy||!canLaunch} onClick={()=>void launchPlan()}>Iniciar partida planejada</button> <button disabled={busy} onClick={()=>void duplicate()}>Duplicar</button> <button disabled={busy} onClick={()=>void deletePlan()}>Excluir</button></>}</section>
 {planId&&<section className="game-card"><h2>Editar partida</h2>
 <label>Nome <input aria-label="Editar nome da partida" value={editName} onChange={e=>setEditName(e.target.value)} maxLength={120}/></label>
 <label>Jogadores <select value={editLimit} onChange={e=>setEditLimit(Number(e.target.value))}>{[2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
 <button disabled={busy||!editName.trim()} onClick={()=>void saveDetails()}>Salvar alterações</button>
 <p>Você pode editar os itens abaixo. As alterações nos itens são salvas imediatamente. Ao iniciar, uma cópia da configuração é congelada para aquela partida.</p></section>}
 {planId&&<section className="game-card"><h2>Itens da partida</h2><label>Rodada <select value={round} onChange={e=>{setRound(Number(e.target.value));setChoice('')}}>{rounds.map(r=><option value={r.number} key={r.number}>{r.name} ({items.filter(i=>i.round_number===r.number).length})</option>)}</select></label>
 <ol>{selected.map((i,index)=><li key={i.id} style={{marginBottom:12}}>
 <strong>{titleOf(i)}</strong>{' '}
 <button disabled={busy||index===0} onClick={()=>void moveItem(i.id,-1)} aria-label={'Subir '+titleOf(i)}>↑</button>{' '}
 <button disabled={busy||index===selected.length-1} onClick={()=>void moveItem(i.id,1)} aria-label={'Descer '+titleOf(i)}>↓</button>{' '}
 <button disabled={busy} onClick={()=>{setReplacing(replacing===i.id?null:i.id);setReplacement('')}}>Substituir</button>{' '}
 <button disabled={busy} onClick={()=>void remove(i.id)}>Remover</button>
 {replacing===i.id&&<div><label>Novo conteúdo <select value={replacement} onChange={e=>setReplacement(e.target.value)}><option value="">Selecione um substituto</option>{catalog[i.content_type].filter(c=>!used.has(i.content_type+':'+c.id)).map(c=><option key={c.id} value={c.id}>{c.title} — {c.category??'Sem categoria'} — Nível {c.difficulty??'?'}</option>)}</select></label>{' '}
 <button disabled={busy||!replacement} onClick={()=>void replaceItem(i.id)}>Confirmar substituição</button>{' '}
 <button disabled={busy} onClick={()=>setReplacing(null)}>Cancelar</button></div>}
 </li>)}</ol>
 <p>Disponíveis nesta categoria de rodada: {catalog[current.type].filter(c=>!used.has(current.type+':'+c.id)).length} de {catalog[current.type].length}</p>
 <label>Adicionar item <select value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Selecione um item ainda não usado</option>{catalog[current.type].filter(c=>!used.has(current.type+':'+c.id)).map(c=><option key={c.id} value={c.id}>{c.title} — {c.category??'Sem categoria'} — Nível {c.difficulty??'?'}</option>)}</select></label>
 <button disabled={busy||!choice} onClick={()=>void add()}>Adicionar à rodada</button>
 <p>Os mesmos itens não podem ser usados duas vezes nesta partida, mesmo em rodadas diferentes.</p></section>}
 </div>
}
