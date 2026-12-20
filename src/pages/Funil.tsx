import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import { Field, Form, Modal } from '../ui'
import { brl } from '../util'
export const STAGES: [string, string][] = [['novo', 'Novo lead'], ['qualificado', 'Qualificado'], ['consulta', 'Consulta agendada'], ['proposta', 'Proposta enviada'], ['fechado', 'Contrato fechado'], ['perdido', 'Perdido']]
export const ORIG: [string, string][] = [['meta', 'Meta Ads'], ['google', 'Google Ads'], ['indicacao', 'Indicação'], ['site', 'Site'], ['organico', 'Orgânico'], ['outro', 'Outro']]
export const leadFields: Field[] = [{ k: 'name', label: 'Nome', required: true }, { k: 'phone', label: 'WhatsApp', type: 'tel' }, { k: 'email', label: 'E-mail', type: 'email' },
{ k: 'area', label: 'Área / assunto' }, { k: 'origin', label: 'Origem', type: 'select', options: ORIG }, { k: 'stage', label: 'Etapa', type: 'select', options: STAGES },
{ k: 'score', label: 'Nota de qualificação (0–100)', type: 'number' }, { k: 'value', label: 'Valor estimado do contrato (R$)', type: 'number' },
{ k: 'gclid', label: 'GCLID (clique do Google Ads)' }, { k: 'fbclid', label: 'FBCLID / ctwa_clid (Meta)' }, { k: 'owner', label: 'Responsável', type: 'ref', ref: 'profiles' }, { k: 'notes', label: 'Observações', type: 'textarea' }]
export default function Funil() {
  const [rows, setRows] = useState<any[] | null>(null); const [edit, setEdit] = useState<any>(null); const [over, setOver] = useState(''); const [err, setErr] = useState('')
  const load = () => sb.from('leads').select('*,profiles(name)').order('updated_at', { ascending: false }).limit(1000).then(({ data, error }) => { if (error) setErr(error.message); setRows(data || []) })
  useEffect(() => { load() }, [])
  async function move(id: string, stage: string) {
    setRows(r => r!.map(x => x.id === id ? { ...x, stage } : x))
    const { error } = await sb.from('leads').update({ stage }).eq('id', id); if (error) { setErr(error.message); load() }
  }
  const clean = (r: any) => { const o: any = {}; leadFields.forEach(f => o[f.k] = r[f.k]); return o }
  return <>
    <div className="row" style={{ marginBottom: 12 }}><small style={{ color: 'var(--mut)' }}>Arraste os cards entre as etapas. Ao avançar, a conversão é registrada para Meta/Google automaticamente.</small><span className="sp" />
      <button className="btn g" onClick={() => setEdit({ stage: 'novo', origin: 'outro' })}>+ Novo lead</button></div>
    {err && <div className="err" style={{ marginBottom: 10 }}>{err}</div>}
    {!rows ? <div className="empty">Carregando…</div> : <div className="kb">{STAGES.map(([k, n]) => { const list = rows.filter(r => r.stage === k)
      return <div key={k} className={'col' + (over === k ? ' drag' : '')} onDragOver={e => { e.preventDefault(); setOver(k) }} onDragLeave={() => setOver('')}
        onDrop={e => { setOver(''); move(e.dataTransfer.getData('id'), k) }}>
        <h4>{n}<span>{list.length}</span></h4>
        {list.map(r => <div key={r.id} className="lc" draggable onDragStart={e => e.dataTransfer.setData('id', r.id)} onClick={() => setEdit(r)}>
          <b>{r.name}</b><small>{r.area || 'Sem assunto'}{r.value ? ' · ' + brl(r.value) : ''}</small>
          <div className="row" style={{ marginTop: 6, gap: 6 }}><span className={'tag ' + (r.origin === 'meta' ? 't-meta' : r.origin === 'google' ? 't-goo' : 't-n')}>{r.origin}</span>
            {r.score != null && <span className="tag t-g">nota {r.score}</span>}{r.profiles?.name && <small>{r.profiles.name}</small>}</div>
          <select className="inp" style={{ marginTop: 8, padding: '4px 8px', fontSize: 12 }} value={r.stage} onClick={e => e.stopPropagation()} onChange={e => move(r.id, e.target.value)}>
            {STAGES.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
        </div>)}
      </div> })}</div>}
    {edit && <Modal title={edit.id ? 'Editar lead' : 'Novo lead'} onClose={() => setEdit(null)}>
      <Form fields={leadFields} value={edit.id ? clean(edit) : edit} onCancel={() => setEdit(null)}
        onSave={async v => { const { error } = edit.id ? await sb.from('leads').update(v).eq('id', edit.id) : await sb.from('leads').insert(v); if (error) return error.message; setEdit(null); load(); return null }}
        onDelete={edit.id ? async () => { const { error } = await sb.from('leads').delete().eq('id', edit.id); if (error) return error.message; setEdit(null); load(); return null } : undefined} />
    </Modal>}
  </>
}
