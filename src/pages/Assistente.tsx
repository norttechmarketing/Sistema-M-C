import { useEffect, useState } from 'react'
import { sb, FN_URL } from '../supabase'
import { loadRef } from '../ui'
import { dth } from '../util'
const KINDS: [string, string][] = [['peticao_inicial', 'Petição inicial'], ['contestacao', 'Contestação / réplica'], ['recurso', 'Recurso / contrarrazões'], ['contrato_honorarios', 'Contrato de honorários'],
['procuracao', 'Procuração e declarações'], ['resumo_processo', 'Resumo de processo'], ['analise_documento', 'Análise de documento'], ['calculo', 'Cálculo (estimativa)'], ['parecer', 'Parecer / pesquisa jurídica'], ['livre', 'Pergunta livre']]
export default function Assistente() {
  const [kind, setKind] = useState('peticao_inicial'); const [client, setClient] = useState(''); const [proc, setProc] = useState('')
  const [prompt, setPrompt] = useState(''); const [out, setOut] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const [clients, setClients] = useState<[string, string][]>([]); const [procs, setProcs] = useState<[string, string][]>([]); const [recent, setRecent] = useState<any[]>([]); const [docId, setDocId] = useState<string | null>(null)
  const [docs, setDocs] = useState<any[]>([]); const [selDocs, setSelDocs] = useState<string[]>([])
  const loadR = () => sb.from('ai_documents').select('id,title,kind,content,created_at').order('created_at', { ascending: false }).limit(15).then(({ data }) => setRecent(data || []))
  useEffect(() => { loadRef('clients', true).then(setClients); loadRef('processes', true).then(setProcs); loadR() }, [])
  useEffect(() => {
    setSelDocs([]); if (!client && !proc) { setDocs([]); return }
    const f = [client && `client_id.eq.${client}`, proc && `process_id.eq.${proc}`].filter(Boolean).join(',')
    sb.from('documents').select('id,name,mime').or(f).order('created_at', { ascending: false }).limit(50).then(({ data }) => setDocs(data || []))
  }, [client, proc])
  async function run() {
    setBusy(true); setErr(''); setOut('')
    const { data: s } = await sb.auth.getSession()
    const r = await fetch(FN_URL + '/assistente', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session?.access_token },
      body: JSON.stringify({ kind, client_id: client || null, process_id: proc || null, prompt, previous: out || undefined, document_ids: selDocs }) }).catch(() => null)
    const j = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    if (!r || !r.ok) return setErr(j.error || 'Falha ao falar com a IA.')
    setOut(j.content); setDocId(j.id); loadR()
  }
  function word() {
    const html = `<html><head><meta charset="utf-8"></head><body style="font-family:'Times New Roman';font-size:12pt;line-height:1.5">${out.replace(/&/g, '&amp;').replace(/</g, '&lt;').split('\n').map(l => `<p>${l || '&nbsp;'}</p>`).join('')}</body></html>`
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/msword' })); a.download = (KINDS.find(k => k[0] === kind)?.[1] || 'documento') + '.doc'; a.click()
  }
  return <div className="ai-grid">
    <div className="card ai-kinds"><h3>O que fazer</h3>{KINDS.map(([k, n]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{n}</button>)}
      <h3 style={{ marginTop: 16, fontSize: 16 }}>Recentes</h3>{recent.map(r => <button key={r.id} style={{ fontSize: 12.5, color: 'var(--mut)' }} onClick={() => { setOut(r.content || ''); setDocId(r.id) }}>{r.title}<br /><small>{dth(r.created_at)}</small></button>)}</div>
    <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
      <div className="card"><div className="form">
        <div className="fld"><label>Cliente (a IA usa a ficha e as conversas)</label><select className="inp" value={client} onChange={e => setClient(e.target.value)}><option value="">—</option>{clients.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
        <div className="fld"><label>Processo (a IA usa dados e andamentos)</label><select className="inp" value={proc} onChange={e => setProc(e.target.value)}><option value="">—</option>{procs.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
        {docs.length > 0 && <div className="fld full"><label>Documentos para a IA ler (até 5)</label><div className="row">{docs.map(d => <label key={d.id} className={'tag ' + (selDocs.includes(d.id) ? 't-g' : 't-n')} style={{ cursor: 'pointer' }}>
          <input type="checkbox" hidden checked={selDocs.includes(d.id)} onChange={e => setSelDocs(x => e.target.checked ? [...x, d.id].slice(0, 5) : x.filter(i => i !== d.id))} />{selDocs.includes(d.id) ? '✓ ' : ''}{d.name}</label>)}</div></div>}
        <div className="fld full"><label>{out ? 'Peça ajustes no texto atual' : 'Descreva o que precisa'}</label><textarea className="inp" value={prompt} onChange={e => setPrompt(e.target.value)}
          placeholder={out ? 'Ex.: inclua pedido de danos morais; resuma em 1 página' : 'Ex.: inicial de rescisão indireta por falta de depósito de FGTS desde março; pedidos: FGTS + 40%, aviso prévio, férias e 13º proporcionais.'} /></div></div>
        {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
        <div className="row" style={{ marginTop: 12 }}>{out && <button className="btn o" onClick={() => { setOut(''); setDocId(null); setPrompt('') }}>Novo documento</button>}<span className="sp" />
          <button className="btn g" disabled={busy || !prompt.trim()} onClick={run}>{busy ? 'A IA está escrevendo…' : out ? 'Ajustar' : 'Gerar'}</button></div></div>
      {out && <div className="card"><div className="row" style={{ marginBottom: 10 }}><b>Rascunho</b><span className="sp" /><button className="btn o sm" onClick={() => navigator.clipboard.writeText(out)}>Copiar</button><button className="btn o sm" onClick={word}>Baixar Word</button>
        {kind === 'contrato_honorarios' && client && <button className="btn sm" onClick={async () => { const { error } = await sb.from('contracts').insert({ client_id: client, title: 'Contrato de honorários', content: out }); alert(error ? error.message : 'Salvo em Contratos como rascunho.') }}>Salvar em Contratos</button>}</div>
        <div className="doc">{out}</div>
        <p style={{ fontSize: 12, color: 'var(--mut)', marginTop: 10 }}>Rascunho gerado por IA{docId ? ', salvo no histórico' : ''}. Revise fatos, valores, prazos e citações antes de usar; a peça deve ser conferida e assinada pelo advogado responsável.</p></div>}
    </div>
  </div>
}
