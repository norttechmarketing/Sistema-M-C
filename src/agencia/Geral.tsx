import { useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { brl } from '../util'
const ORIG: Record<string, string> = { meta: 'Meta Ads', google: 'Google Ads', site: 'Site', indicacao: 'Indicação', organico: 'Orgânico', outro: 'Não identificado' }
export default function Geral() {
  const [dias, setDias] = useState(30); const [leads, setLeads] = useState<any[] | null>(null); const [spend, setSpend] = useState<any[]>([])
  useEffect(() => {
    const ini = new Date(Date.now() - dias * 864e5).toISOString()
    sb.from('leads').select('id,origin,stage,value,sold_at,created_at,campaign_name,adset_name,ad_name,ad_id,utm_campaign').gte('created_at', ini).limit(10000).then(({ data }) => setLeads(data || []))
    sb.from('ad_spend').select('*').gte('date', ini.slice(0, 10)).limit(20000).then(({ data }) => setSpend(data || []))
  }, [dias])
  const r = useMemo(() => {
    if (!leads) return null
    const vendas = leads.filter(l => l.stage === 'fechado'), receita = vendas.reduce((a, l) => a + Number(l.value || 0), 0), gasto = spend.reduce((a, s) => a + Number(s.spend), 0)
    const metaLeads = leads.filter(l => l.origin === 'meta').length
    const porOrig = Object.keys(ORIG).map(o => { const ls = leads.filter(l => l.origin === o); const v = ls.filter(l => l.stage === 'fechado'); return { o, n: ls.length, v: v.length, rec: v.reduce((a, l) => a + Number(l.value || 0), 0) } }).filter(x => x.n)
    const camp = new Map<string, any>()
    const key = (l: any) => l.campaign_name || l.utm_campaign || (l.origin === 'meta' ? '(Meta sem campanha identificada)' : l.origin === 'google' ? '(Google sem campanha)' : null)
    for (const l of leads) { const k = key(l); if (!k) continue; const c = camp.get(k) || { nome: k, leads: 0, vendas: 0, rec: 0, gasto: 0 }; c.leads++; if (l.stage === 'fechado') { c.vendas++; c.rec += Number(l.value || 0) } camp.set(k, c) }
    for (const s of spend) { const c = camp.get(s.campaign_name) || { nome: s.campaign_name, leads: 0, vendas: 0, rec: 0, gasto: 0 }; c.gasto += Number(s.spend); camp.set(s.campaign_name, c) }
    const ads = new Map<string, any>()
    for (const l of leads.filter(l => l.ad_id || l.ad_name)) { const k = l.ad_id || l.ad_name; const a = ads.get(k) || { nome: l.ad_name || 'Anúncio ' + l.ad_id, camp: l.campaign_name, leads: 0, vendas: 0, rec: 0, gasto: 0 }; a.leads++; if (l.stage === 'fechado') { a.vendas++; a.rec += Number(l.value || 0) } ads.set(k, a) }
    for (const s of spend) { const a = ads.get(s.ad_id) || { nome: s.ad_name, camp: s.campaign_name, leads: 0, vendas: 0, rec: 0, gasto: 0 }; a.gasto += Number(s.spend); ads.set(s.ad_id, a) }
    return { total: leads.length, vendas: vendas.length, receita, gasto, metaLeads, porOrig, camp: [...camp.values()].sort((a, b) => b.leads - a.leads || b.gasto - a.gasto), ads: [...ads.values()].sort((a, b) => b.leads - a.leads || b.gasto - a.gasto).slice(0, 30) }
  }, [leads, spend])
  if (!r) return <div className="empty">Carregando…</div>
  const pct = (a: number, b: number) => b ? (a / b * 100).toFixed(1) + '%' : '—'
  const roas = (rec: number, g: number) => g ? (rec / g).toFixed(2) + 'x' : '—'
  const Tab = ({ rows, ad }: { rows: any[]; ad?: boolean }) => !rows.length ? <div className="empty" style={{ padding: 16 }}>Sem dados no período.</div> :
    <div className="tbl"><table><thead><tr><th>{ad ? 'Anúncio' : 'Campanha'}</th><th>Leads</th><th>Vendas</th><th>Conversão</th><th>Receita</th><th>Investido</th><th>CPL</th><th>ROAS</th></tr></thead>
      <tbody>{rows.map((c, i) => <tr key={i}><td><b>{c.nome}</b>{ad && c.camp && <><br /><small style={{ color: 'var(--mut)' }}>{c.camp}</small></>}</td><td>{c.leads}</td><td>{c.vendas}</td><td>{pct(c.vendas, c.leads)}</td><td>{brl(c.rec)}</td><td>{c.gasto ? brl(c.gasto) : '—'}</td><td>{c.gasto && c.leads ? brl(c.gasto / c.leads) : '—'}</td><td><b>{roas(c.rec, c.gasto)}</b></td></tr>)}</tbody></table></div>
  return <>
    <div className="row" style={{ marginBottom: 14 }}>{[7, 30, 90].map(d => <button key={d} className={'btn sm ' + (dias === d ? 'g' : 'o')} onClick={() => setDias(d)}>Últimos {d} dias</button>)}</div>
    <div className="kpis">
      <div className="kpi"><small>Leads</small><b>{r.total}</b></div><div className="kpi"><small>Vendas</small><b>{r.vendas}</b></div>
      <div className="kpi"><small>Taxa de conversão</small><b>{pct(r.vendas, r.total)}</b></div><div className="kpi"><small>Receita atribuída</small><b>{brl(r.receita)}</b></div>
      <div className="kpi"><small>Investido (Meta)</small><b>{brl(r.gasto)}</b></div><div className="kpi"><small>CPL Meta</small><b>{r.gasto && r.metaLeads ? brl(r.gasto / r.metaLeads) : '—'}</b></div>
      <div className="kpi"><small>ROAS</small><b>{roas(r.receita, r.gasto)}</b></div>
    </div>
    <div className="card" style={{ marginBottom: 14 }}><h3>Origem dos leads</h3>
      {r.porOrig.map(x => <div key={x.o} className="row" style={{ marginBottom: 10, flexWrap: 'nowrap' }}><span style={{ width: 140, fontSize: 13 }}>{ORIG[x.o]}</span><div className="bar" style={{ flex: 1 }}><i style={{ width: (x.n / r.total * 100) + '%' }} /></div>
        <span style={{ width: 230, textAlign: 'right', fontSize: 13 }}><b>{x.n}</b> leads · {x.v} vendas · {brl(x.rec)}</span></div>)}</div>
    <div className="card" style={{ marginBottom: 14 }}><h3>Campanhas</h3><Tab rows={r.camp} /></div>
    <div className="card"><h3>Anúncios <small>Meta: clique para WhatsApp e links rastreados</small></h3><Tab rows={r.ads} ad /></div>
  </>
}
