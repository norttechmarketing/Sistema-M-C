import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import { brl, dt, dth, today } from '../util'
const STAGES = [['novo', 'Novos'], ['qualificado', 'Qualificados'], ['consulta', 'Consulta'], ['proposta', 'Proposta'], ['fechado', 'Fechados']]
import { can } from '../supabase'
export default function Dashboard({ me }: { me: { role: string } }) {
  const fin = can(me.role, 'fin')
  const [d, setD] = useState<any>(null)
  useEffect(() => { (async () => {
    const m0 = today().slice(0, 7) + '-01'
    const [l, ev, pr, tr, ct] = await Promise.all([
      sb.from('leads').select('stage,origin,created_at,value').gte('created_at', m0),
      sb.from('events').select('id,title,kind,starts_at,clients(name)').gte('starts_at', new Date().toISOString()).eq('done', false).order('starts_at').limit(8),
      sb.from('processes').select('id,number,next_deadline,clients(name)').not('next_deadline', 'is', null).gte('next_deadline', today()).order('next_deadline').limit(8),
      sb.from('transactions').select('kind,amount,paid_at,due_date').or(`paid_at.gte.${m0},paid_at.is.null`),
      sb.from('contracts').select('value').eq('status', 'assinado').gte('signed_at', m0)])
    setD({ l: l.data || [], ev: ev.data || [], pr: pr.data || [], tr: tr.data || [], ct: ct.data || [] })
  })() }, [])
  if (!d) return <div className="empty">Carregando…</div>
  const cnt = (s: string) => d.l.filter((x: any) => x.stage === s).length
  const rec = d.tr.filter((t: any) => t.kind === 'receita' && t.paid_at).reduce((a: number, t: any) => a + +t.amount, 0)
  const aRec = d.tr.filter((t: any) => t.kind === 'receita' && !t.paid_at).reduce((a: number, t: any) => a + +t.amount, 0)
  const max = Math.max(1, d.l.length)
  const orig = ['meta', 'google', 'indicacao', 'site', 'organico', 'outro'].map(o => [o, d.l.filter((x: any) => x.origin === o).length] as [string, number])
  return <>
    <div className="kpis">
      <div className="kpi"><small>Leads no mês</small><b>{d.l.length}</b></div>
      <div className="kpi"><small>Qualificados ou além</small><b>{d.l.filter((x: any) => !['novo', 'perdido'].includes(x.stage)).length}</b></div>
      <div className="kpi"><small>Contratos fechados</small><b>{cnt('fechado')}</b></div>
      {fin && <div className="kpi"><small>Recebido no mês</small><b>{brl(rec)}</b></div>}
      {fin && <div className="kpi"><small>A receber</small><b>{brl(aRec)}</b></div>}
    </div>
    <div className="grid2">
      <div className="card"><h3>Funil do mês <small>leads criados neste mês</small></h3>
        {STAGES.map(([k, n]) => { const c = k === 'novo' ? d.l.length : d.l.filter((x: any) => STAGES.findIndex(s => s[0] === x.stage) >= STAGES.findIndex(s => s[0] === k)).length
          return <div key={k} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}><span style={{ width: 110, color: 'var(--mut)', fontSize: 13 }}>{n}</span>
            <div style={{ flex: 1, background: '#f3efe6', borderRadius: 7 }}><div style={{ width: Math.max(4, c / max * 100) + '%', height: 26, borderRadius: 7, background: 'linear-gradient(90deg,var(--gd),var(--gd2))' }} /></div><b style={{ width: 36, textAlign: 'right' }}>{c}</b></div> })}
        <h3 style={{ marginTop: 18 }}>Origem dos leads</h3>
        <div className="row">{orig.map(([o, c]) => <span key={o} className={'tag ' + (o === 'meta' ? 't-meta' : o === 'google' ? 't-goo' : 't-n')}>{o}: {c}</span>)}</div>
      </div>
      <div style={{ display: 'grid', gap: 14 }}>
        <div className="card"><h3>Próximos compromissos <a href="#agenda" style={{ fontSize: 12, fontFamily: 'Manrope', color: '#7a5a20' }}>ver agenda</a></h3>
          {!d.ev.length ? <div className="empty" style={{ padding: 16 }}>Sem compromissos futuros.</div> : d.ev.map((e: any) => <div key={e.id} className="row" style={{ padding: '7px 0', borderBottom: '1px solid #f0ece3', flexWrap: 'nowrap' }}>
            <span className="tag t-g">{e.kind}</span><span style={{ flex: 1 }}>{e.title}{e.clients?.name ? ' · ' + e.clients.name : ''}</span><small>{dth(e.starts_at)}</small></div>)}</div>
        <div className="card"><h3>Prazos de processos</h3>
          {!d.pr.length ? <div className="empty" style={{ padding: 16 }}>Nenhum prazo cadastrado.</div> : d.pr.map((p: any) => <div key={p.id} className="row" style={{ padding: '7px 0', borderBottom: '1px solid #f0ece3', flexWrap: 'nowrap' }}>
            <span style={{ flex: 1 }}><b>{p.number || 'Sem número'}</b> · {p.clients?.name || '—'}</span><span className={'tag ' + (new Date(p.next_deadline) < new Date(Date.now() + 3 * 864e5) ? 't-b' : 't-n')}>{dt(p.next_deadline)}</span></div>)}</div>
      </div>
    </div>
  </>
}
