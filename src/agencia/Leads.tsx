import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import { Modal } from '../ui'
import { brl, dth } from '../util'
const OT: Record<string, string> = { meta: 't-meta', google: 't-goo' }
export default function Leads() {
  const [rows, setRows] = useState<any[] | null>(null); const [f, setF] = useState(''); const [q, setQ] = useState(''); const [venda, setVenda] = useState<any>(null); const [val, setVal] = useState('')
  const load = () => { let x = sb.from('leads').select('id,name,phone,origin,stage,value,sold_at,created_at,campaign_name,adset_name,ad_name,ad_id,ad_headline,utm_source,utm_campaign,gclid,fbclid,track_code').order('created_at', { ascending: false }).limit(1000); if (f) x = x.eq('origin', f); x.then(({ data }) => setRows(data || [])) }
  useEffect(load, [f])
  const shown = rows?.filter(r => !q || [r.name, r.phone, r.campaign_name, r.ad_name].some(v => String(v || '').toLowerCase().includes(q.toLowerCase())))
  return <div className="card">
    <div className="row" style={{ marginBottom: 12 }}><input className="search" placeholder="Buscar nome, telefone, campanha…" value={q} onChange={e => setQ(e.target.value)} />
      <select className="inp" style={{ width: 180 }} value={f} onChange={e => setF(e.target.value)}><option value="">Todas as origens</option><option value="meta">Meta Ads</option><option value="google">Google Ads</option><option value="site">Site</option><option value="outro">Não identificado</option></select></div>
    {!shown ? <div className="empty">Carregando…</div> : !shown.length ? <div className="empty">Nenhum lead.</div> :
      <div className="tbl"><table><thead><tr><th>Lead</th><th>Origem</th><th>Campanha / anúncio</th><th>Etapa</th><th>Venda</th><th>Entrou</th><th /></tr></thead><tbody>{shown.map(r => <tr key={r.id}>
        <td><b>{r.name}</b><br /><small style={{ color: 'var(--mut)' }}>{r.phone}</small></td>
        <td><span className={'tag ' + (OT[r.origin] || 't-n')}>{r.origin}</span>{(r.fbclid || r.gclid) && <><br /><small style={{ color: 'var(--mut)' }}>{r.fbclid ? 'clique Meta ✓' : 'GCLID ✓'}</small></>}</td>
        <td style={{ fontSize: 12.5 }}>{r.campaign_name || r.utm_campaign || '—'}{(r.ad_name || r.ad_headline) && <><br /><small style={{ color: 'var(--mut)' }}>{r.ad_name || r.ad_headline}</small></>}</td>
        <td><span className="tag t-n">{r.stage}</span></td><td>{r.stage === 'fechado' ? <b>{brl(r.value)}</b> : '—'}</td><td>{dth(r.created_at)}</td>
        <td>{r.stage !== 'fechado' && <button className="btn sm g" onClick={() => { setVenda(r); setVal(r.value || '') }}>Marcar venda</button>}</td></tr>)}</tbody></table></div>}
    {venda && <Modal title={'Venda · ' + venda.name} onClose={() => setVenda(null)}>
      <div className="fld"><label>Valor da venda (R$)</label><input className="inp" inputMode="decimal" value={val} onChange={e => setVal(e.target.value)} /></div>
      <p style={{ fontSize: 12.5, color: 'var(--mut)', margin: '10px 0' }}>Ao salvar, o lead vai para "fechado" e a conversão de compra com valor é enviada para a plataforma de origem.</p>
      <div className="row"><span className="sp" /><button className="btn g" onClick={async () => { const v = Number(String(val).replace(/\./g, '').replace(',', '.')); if (!v) return alert('Informe o valor.'); const { error } = await sb.from('leads').update({ stage: 'fechado', value: v }).eq('id', venda.id); if (error) alert(error.message); else { setVenda(null); load() } }}>Salvar venda</button></div>
    </Modal>}
  </div>
}
