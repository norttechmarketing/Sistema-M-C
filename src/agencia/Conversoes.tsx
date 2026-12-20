import { useEffect, useState } from 'react'
import { sb, callFn } from '../supabase'
import { brl, dth, csv } from '../util'
const S: Record<string, string> = { pendente: 't-w', enviado: 't-ok', ignorado: 't-n', erro: 't-b' }
export default function Conversoes() {
  const [rows, setRows] = useState<any[] | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [plat, setPlat] = useState('meta')
  const load = () => sb.from('conversion_events').select('*,leads(name,gclid,sold_at)').eq('platform', plat).order('created_at', { ascending: false }).limit(500).then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [plat])
  async function enviar() { setBusy(true); setMsg(''); try { const r = await callFn('norttrack', { action: 'enviar' }); setMsg(r.aviso || `Enviados: ${r.enviados} · erros: ${r.erros} · ignorados: ${r.ignorados}`) } catch (e: any) { setMsg(e.message) } setBusy(false); load() }
  async function exportarGoogle() {
    const { data: g } = await sb.from('agency_settings').select('value').eq('key', 'google').maybeSingle(); const names = g?.value?.conversion_names || {}
    const pend = (rows || []).filter(r => r.status === 'pendente' && r.leads?.gclid && names[r.event])
    if (!pend.length) return alert('Nenhuma conversão do Google pendente com GCLID.')
    const fmt = (d: string) => { const x = new Date(new Date(d).getTime() - 3 * 3600e3).toISOString(); return x.slice(0, 10) + ' ' + x.slice(11, 19) + '-03:00' }
    csv('google-ads-conversoes', pend.map(r => ({ 'Google Click ID': r.leads.gclid, 'Conversion Name': names[r.event], 'Conversion Time': fmt(r.created_at), 'Conversion Value': r.value || '', 'Conversion Currency': 'BRL' })))
    if (confirm('Marcar estas conversões como enviadas? (faça o upload do arquivo no Google Ads → Conversões → Uploads)')) { await sb.from('conversion_events').update({ status: 'enviado', sent_at: new Date().toISOString() }).in('id', pend.map(r => r.id)); load() }
  }
  return <div className="card">
    <div className="row" style={{ marginBottom: 12 }}>{[['meta', 'Meta'], ['google', 'Google Ads']].map(([k, n]) => <button key={k} className={'btn sm ' + (plat === k ? 'g' : 'o')} onClick={() => setPlat(k)}>{n}</button>)}<span className="sp" />
      {plat === 'meta' ? <button className="btn g" disabled={busy} onClick={enviar}>{busy ? 'Enviando…' : 'Enviar pendentes agora'}</button> : <button className="btn g" onClick={exportarGoogle}>Exportar para upload no Google Ads</button>}</div>
    {msg && <div className="note" style={{ marginBottom: 10 }}>{msg}</div>}
    <p style={{ fontSize: 12.5, color: 'var(--mut)', marginBottom: 10 }}>{plat === 'meta' ? 'Envio automático a cada 10 minutos pela API de Conversões.' : 'Conversões offline por GCLID: exporte e faça o upload no Google Ads (ou agende o upload por planilha).'}</p>
    {!rows ? <div className="empty">Carregando…</div> : !rows.length ? <div className="empty">Nenhum evento.</div> :
      <div className="tbl"><table><thead><tr><th>Quando</th><th>Lead</th><th>Evento</th><th>Valor</th><th>Situação</th><th>Tentativas</th></tr></thead><tbody>{rows.map(r => <tr key={r.id}>
        <td>{dth(r.created_at)}</td><td><b>{r.leads?.name || '—'}</b></td><td>{r.event}</td><td>{r.value ? brl(r.value) : '—'}</td>
        <td><span className={'tag ' + S[r.status]}>{r.status}</span>{r.error && <><br /><small style={{ color: 'var(--mut)' }}>{r.error}</small></>}</td><td>{r.attempts}</td></tr>)}</tbody></table></div>}
  </div>
}
