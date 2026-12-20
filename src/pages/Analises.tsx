import { useEffect, useState } from 'react'
import { sb, callFn } from '../supabase'
import { dth } from '../util'
export default function Analises() {
  const [leads, setLeads] = useState<any[] | null>(null); const [wait, setWait] = useState<any[]>([]); const [busy, setBusy] = useState(''); const [err, setErr] = useState('')
  const load = () => {
    sb.from('leads').select('id,name,stage,origin,score,ai_summary,ai_next,ai_sentiment,ai_intent,ai_updated_at,conversations(id)').not('stage', 'in', '(fechado,perdido)').order('score', { ascending: false, nullsFirst: false }).limit(200).then(({ data }) => setLeads(data || []))
    sb.from('conversations').select('id,name,phone,last_message_at,profiles(name)').eq('last_direction', 'in').lt('last_message_at', new Date(Date.now() - 36e5 * 2).toISOString()).order('last_message_at').limit(50).then(({ data }) => setWait(data || []))
  }
  useEffect(load, [])
  async function analisar(l: any) { const cid = l.conversations?.[0]?.id; if (!cid) return setErr('Este lead não tem conversa no WhatsApp para analisar.'); setBusy(l.id); setErr('')
    try { await callFn('analise', { conversation_id: cid }); load() } catch (e: any) { setErr(e.message) } setBusy('') }
  const cls = (s?: number) => s == null ? 't-n' : s >= 70 ? 't-ok' : s >= 40 ? 't-w' : 't-b'
  return <div className="grid2">
    <div className="card"><h3>Leads em aberto por chance de fechar <small>nota e resumo gerados pela IA a partir da conversa</small></h3>
      {err && <div className="err" style={{ marginBottom: 10 }}>{err}</div>}
      {!leads ? <div className="empty">Carregando…</div> : !leads.length ? <div className="empty">Nenhum lead em aberto.</div> :
        <div className="tbl"><table><thead><tr><th>Lead</th><th>Nota</th><th>Resumo e próximo passo</th><th /></tr></thead><tbody>{leads.map(l => <tr key={l.id}>
          <td><b>{l.name}</b><br /><small style={{ color: 'var(--mut)' }}>{l.stage} · {l.origin}</small></td>
          <td><span className={'tag ' + cls(l.score)}>{l.score ?? '—'}</span></td>
          <td style={{ fontSize: 13, maxWidth: 420 }}>{l.ai_summary || <span style={{ color: 'var(--mut)' }}>Ainda não analisado</span>}{l.ai_next && <><br /><b>→ {l.ai_next}</b></>}{l.ai_updated_at && <><br /><small style={{ color: 'var(--mut)' }}>{dth(l.ai_updated_at)}{l.ai_sentiment ? ' · ' + l.ai_sentiment : ''}</small></>}</td>
          <td><button className="btn o sm" disabled={busy === l.id || !l.conversations?.length} onClick={() => analisar(l)}>{busy === l.id ? '…' : 'Analisar'}</button></td></tr>)}</tbody></table></div>}
    </div>
    <div className="card"><h3>Clientes sem resposta <small>há mais de 2h</small></h3>
      {!wait.length ? <div className="empty" style={{ padding: 16 }}>Ninguém esperando. 👍</div> : wait.map(c => <a key={c.id} href="#chat" className="row" style={{ padding: '9px 0', borderBottom: '1px solid #f0ece3', flexWrap: 'nowrap' }}>
        <span className="tag t-b">aguardando</span><span style={{ flex: 1 }}><b>{c.name || c.phone}</b>{c.profiles?.name ? ' · ' + c.profiles.name : ''}</span><small>{dth(c.last_message_at)}</small></a>)}</div>
  </div>
}
