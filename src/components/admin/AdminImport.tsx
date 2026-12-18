import { useMemo, useState } from 'react'
import { createAdminAnagram, createAdminQuestion, createAdminWarmupQuestion, listAdminAnagrams, listAdminQuestions, listAdminWarmupQuestions, type AdminAnagramInput, type AdminQuestionInput, type AdminWarmupQuestionInput } from '../../lib/admin'

type Kind = 'questions' | 'anagrams' | 'warmup'
type RawRow = Record<string, unknown>
type Preview = { row: number; label: string; status: 'ready' | 'duplicate' | 'error'; message: string; input?: AdminQuestionInput | AdminAnagramInput | AdminWarmupQuestionInput }

const text = (value: unknown) => String(value ?? '').trim()
const norm = (value: string) => value.trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')
const bool = (value: unknown) => !['false','0','não','nao','inativo'].includes(text(value).toLocaleLowerCase('pt-BR'))
const difficulty = (value: unknown) => { const v=text(value); if(!v) return null; const n=Number(v); if(!Number.isInteger(n)||n<1||n>5) throw new Error('Dificuldade deve ser de 1 a 5.'); return n }

function parseCsv(source: string): RawRow[] {
  const rows: string[][]=[]; let row:string[]=[]; let field=''; let quoted=false
  for(let i=0;i<source.length;i++){ const c=source[i]; if(c==='"'){ if(quoted&&source[i+1]==='"'){field+='"';i++}else quoted=!quoted } else if(c===','&&!quoted){row.push(field);field=''} else if((c==='\n'||c==='\r')&&!quoted){ if(c==='\r'&&source[i+1]==='\n')i++; row.push(field); if(row.some(v=>v.trim()))rows.push(row); row=[];field='' } else field+=c }
  row.push(field); if(row.some(v=>v.trim()))rows.push(row); if(rows.length<2)return []
  const headers=rows[0].map(v=>v.trim().toLocaleLowerCase('pt-BR'))
  return rows.slice(1).map(values=>Object.fromEntries(headers.map((h,i)=>[h,values[i]??''])))
}

async function readRows(file: File): Promise<RawRow[]> {
  if(file.name.toLowerCase().endsWith('.csv')) return parseCsv(await file.text())
  const XLSX=await import('xlsx'); const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}); const ws=wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json<RawRow>(ws,{defval:''})
}

function questionInput(r: RawRow): AdminQuestionInput {
  const correct=text(r.correct_answer ?? r.resposta_correta).toUpperCase()
  if(!['A','B','C'].includes(correct)) throw new Error('Resposta correta deve ser A, B ou C.')
  const input={question:text(r.question ?? r.pergunta),answerA:text(r.answer_a ?? r.alternativa_a),answerB:text(r.answer_b ?? r.alternativa_b),answerC:text(r.answer_c ?? r.alternativa_c),correctAnswer:correct as 'A'|'B'|'C',category:text(r.category ?? r.categoria),difficulty:difficulty(r.difficulty ?? r.dificuldade),active:bool(r.active ?? r.ativo ?? true)}
  if(!input.question||!input.answerA||!input.answerB||!input.answerC) throw new Error('Pergunta e alternativas A, B e C são obrigatórias.')
  return input
}
function warmupInput(r: RawRow): AdminWarmupQuestionInput {
  const input={question:text(r.question ?? r.pergunta),answer:text(r.answer ?? r.resposta ?? r.resposta_correta),category:text(r.category ?? r.categoria),active:bool(r.active ?? r.ativo ?? true)}
  if(!input.question||!input.answer) throw new Error('Pergunta e resposta única são obrigatórias.')
  const level=difficulty(r.difficulty ?? r.dificuldade)
  if(level!==null&&level!==1) throw new Error('O aquecimento deve ter dificuldade 1.')
  return input
}
function chars(v:string){return Array.from(v.toLocaleUpperCase('pt-BR')).filter(c=>!(/\s/u.test(c))).sort((a,b)=>a.localeCompare(b,'pt-BR')).join('')}
function anagramInput(r: RawRow): AdminAnagramInput {
  const input={answer:text(r.answer ?? r.resposta ?? r.word ?? r.palavra),scrambled:text(r.scrambled ?? r.anagrama),category:text(r.category ?? r.categoria),difficulty:difficulty(r.difficulty ?? r.dificuldade),active:bool(r.active ?? r.ativo ?? true)}
  if(!input.answer||!input.scrambled) throw new Error('Resposta e anagrama são obrigatórios.')
  if(chars(input.answer)!==chars(input.scrambled)) throw new Error('O anagrama não usa exatamente as letras da resposta.')
  return input
}
function downloadTemplate(kind:Kind){
  const csv=kind==='warmup'?'question,answer,category,active\n"Qual é a capital do Brasil?","Brasília","Conhecimentos Gerais",true\n':kind==='questions'?'question,answer_a,answer_b,answer_c,correct_answer,category,difficulty,active\n"Qual é a capital do Brasil?","São Paulo","Brasília","Rio de Janeiro",B,Geografia,1,true\n':'answer,scrambled,category,difficulty,active\nBRASIL,SILBAR,Geografia,1,true\n'
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=kind==='warmup'?'modelo-aquecimento.csv':kind==='questions'?'modelo-perguntas.csv':'modelo-anagramas.csv';a.click();URL.revokeObjectURL(a.href)
}

export function AdminImport(){
  const [kind,setKind]=useState<Kind>('questions'); const [file,setFile]=useState<File|null>(null); const [preview,setPreview]=useState<Preview[]>([]); const [busy,setBusy]=useState(false); const [error,setError]=useState<string|null>(null); const [done,setDone]=useState<string|null>(null)
  const counts=useMemo(()=>({ready:preview.filter(x=>x.status==='ready').length,duplicate:preview.filter(x=>x.status==='duplicate').length,error:preview.filter(x=>x.status==='error').length}),[preview])
  async function analyze(){if(!file)return;setBusy(true);setError(null);setDone(null);try{const rows=await readRows(file);if(!rows.length)throw new Error('O arquivo não possui linhas de conteúdo.');const existing=kind==='warmup'?new Set((await listAdminWarmupQuestions()).map(x=>norm(x.question))):kind==='questions'?new Set((await listAdminQuestions()).map(x=>norm(x.question))):new Set((await listAdminAnagrams()).map(x=>norm(x.answer??x.word??'')));const within=new Set<string>();const result=rows.map((r,i)=>{try{const input=kind==='warmup'?warmupInput(r):kind==='questions'?questionInput(r):anagramInput(r);const label='question' in input?input.question:input.answer;const key=norm(label);if(existing.has(key)||within.has(key))return{row:i+2,label,status:'duplicate' as const,message:'Duplicado — será ignorado.',input};within.add(key);return{row:i+2,label,status:'ready' as const,message:'Pronto para importar.',input}}catch(e){return{row:i+2,label:text(r.question??r.pergunta??r.answer??r.resposta??r.word??r.palavra)||'Linha sem identificação',status:'error' as const,message:e instanceof Error?e.message:'Linha inválida.'}}});setPreview(result)}catch(e){setError(e instanceof Error?e.message:'Não foi possível ler o arquivo.')}finally{setBusy(false)}}
  async function importRows(){const ready=preview.filter(x=>x.status==='ready'&&x.input);if(!ready.length)return;setBusy(true);setError(null);setDone(null);let imported=0;try{for(const item of ready){if(kind==='warmup')await createAdminWarmupQuestion(item.input as AdminWarmupQuestionInput);else if(kind==='questions')await createAdminQuestion(item.input as AdminQuestionInput);else await createAdminAnagram(item.input as AdminAnagramInput);imported++}setDone(`${imported} ${kind==='anagrams'?'anagramas importados':'perguntas importadas'} com sucesso.`);setPreview([]);setFile(null)}catch(e){setError(`Importação interrompida após ${imported} registros. ${e instanceof Error?e.message:''}`)}finally{setBusy(false)}}
  return <>
    <div className="admin-page-heading"><div><p className="admin-kicker">BANCO DE CONTEÚDO</p><h2>Importação em massa</h2><p>Importe perguntas de aquecimento, de múltipla escolha ou anagramas por CSV ou Excel, revise tudo antes de gravar e ignore duplicados automaticamente.</p></div></div>
    <section className="admin-panel admin-import-controls">
      <label>Tipo de conteúdo<select value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as Kind);setPreview([]);setFile(null);setDone(null)}}><option value="warmup">Aquecimento (resposta única)</option><option value="questions">Múltipla escolha (3 alternativas)</option><option value="anagrams">Anagramas</option></select></label>
      <label>Arquivo CSV ou Excel<input key={kind} type="file" disabled={busy} accept=".csv,.xlsx,.xls" onChange={e=>{setFile(e.target.files?.[0]??null);setPreview([]);setDone(null)}} /></label>
      <div className="admin-import-actions"><button className="secondary-button" onClick={()=>downloadTemplate(kind)}>Baixar modelo CSV</button><button className="primary-button" disabled={!file||busy} onClick={()=>void analyze()}>{busy?'Analisando...':'Analisar arquivo'}</button></div>
    </section>
    <section className="admin-panel admin-settings-note"><strong>Antes de importar</strong><p>Nenhum dado é gravado durante a análise. Linhas inválidas são destacadas e duplicados são ignorados. Duplicidade é verificada pela pergunta ou pela resposta do anagrama, sem diferenciar maiúsculas/minúsculas e espaços repetidos.</p></section>
    {error&&<p className="error-box">{error}</p>}{done&&<p className="success-box">{done}</p>}
    {preview.length>0&&<><div className="admin-import-summary"><span className="ready">{counts.ready} prontos</span><span>{counts.duplicate} duplicados</span><span className={counts.error?'bad':''}>{counts.error} com erro</span></div><div className="admin-import-table-wrap"><table className="admin-import-table"><thead><tr><th>Linha</th><th>Conteúdo</th><th>Status</th><th>Detalhe</th></tr></thead><tbody>{preview.map(x=><tr key={x.row} className={`import-${x.status}`}><td>{x.row}</td><td>{x.label}</td><td>{x.status==='ready'?'Pronto':x.status==='duplicate'?'Duplicado':'Erro'}</td><td>{x.message}</td></tr>)}</tbody></table></div><div className="admin-import-footer"><button className="primary-button" disabled={!counts.ready||busy} onClick={()=>void importRows()}>{busy?'Importando...':`Importar ${counts.ready} registros válidos`}</button></div></>}
  </>
}
