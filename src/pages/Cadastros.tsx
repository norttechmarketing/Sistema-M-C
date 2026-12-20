import { useState } from 'react'
import { Crud, Field, Modal } from '../ui'
import { sb } from '../supabase'
import { brl, dt, dth, today } from '../util'
import { Documentos } from '../ui-docs'

const AREAS: [string, string][] = ['Trabalhista', 'Cível', 'Família', 'Previdenciário', 'Empresarial', 'Tributário', 'Criminal', 'Consumidor', 'Outro'].map(a => [a, a])
const ST: Record<string, string> = { ativo: 't-ok', suspenso: 't-w', sentenciado: 't-bl', arquivado: 't-n', encerrado: 't-n', rascunho: 't-n', enviado: 't-w', assinado: 't-ok', cancelado: 't-b' }
export const tag = (s: string) => <span className={'tag ' + (ST[s] || 't-n')}>{s}</span>

export function Clientes() {
  const [doc, setDoc] = useState<any>(null)
  const f: Field[] = [{ k: 'name', label: 'Nome / Razão social', required: true, full: true }, { k: 'doc', label: 'CPF / CNPJ' }, { k: 'phone', label: 'WhatsApp', type: 'tel' },
  { k: 'email', label: 'E-mail', type: 'email' }, { k: 'origin', label: 'Origem', type: 'select', options: [['meta', 'Meta Ads'], ['google', 'Google Ads'], ['indicacao', 'Indicação'], ['site', 'Site'], ['organico', 'Orgânico'], ['outro', 'Outro']] },
  { k: 'address', label: 'Endereço', full: true }, { k: 'notes', label: 'Observações', type: 'textarea' }]
  return <><Crud table="clients" order="name" asc title="cliente" fields={f} searchKeys={['name', 'doc', 'phone', 'email']} extra={r => <button className="btn o sm" onClick={() => setDoc(r)}>Documentos</button>}
    cols={[{ k: 'name', label: 'Nome', render: r => <b>{r.name}</b> }, { k: 'doc', label: 'CPF/CNPJ' }, { k: 'phone', label: 'WhatsApp' }, { k: 'email', label: 'E-mail' }, { k: 'created_at', label: 'Cadastro', render: r => dt(r.created_at) }]} />
    {doc && <Documentos clientId={doc.id} title={doc.name} close={() => setDoc(null)} />}</>
}

function Andamentos({ p, close }: { p: any; close: () => void }) {
  const [list, setList] = useState<any[] | null>(null); const [d, setD] = useState(today()); const [t, setT] = useState('')
  const load = () => sb.from('process_events').select('*').eq('process_id', p.id).order('date', { ascending: false }).then(({ data }) => setList(data || []))
  if (!list) load()
  return <Modal title={'Andamentos · ' + (p.number || 'sem número')} onClose={close}>
    <div className="row" style={{ marginBottom: 14 }}><input className="inp" type="date" style={{ width: 160 }} value={d} onChange={e => setD(e.target.value)} />
      <input className="inp" style={{ flex: 1 }} placeholder="Descreva o andamento" value={t} onChange={e => setT(e.target.value)} />
      <button className="btn g" disabled={!t.trim()} onClick={async () => { await sb.from('process_events').insert({ process_id: p.id, date: d, description: t.trim() }); setT(''); load() }}>Adicionar</button></div>
    {!list ? 'Carregando…' : !list.length ? <div className="empty">Nenhum andamento registrado.</div> :
      list.map(a => <div key={a.id} style={{ padding: '10px 0', borderBottom: '1px solid #f0ece3' }}><b>{dt(a.date)}</b> — {a.description}</div>)}
  </Modal>
}

export function Processos() {
  const [and, setAnd] = useState<any>(null); const [doc, setDoc] = useState<any>(null)
  const f: Field[] = [{ k: 'number', label: 'Número do processo' }, { k: 'client_id', label: 'Cliente', type: 'ref', ref: 'clients' }, { k: 'area', label: 'Área', type: 'select', options: AREAS },
  { k: 'court', label: 'Vara / Tribunal' }, { k: 'opposing_party', label: 'Parte contrária' }, { k: 'status', label: 'Situação', type: 'select', options: Object.keys(ST).slice(0, 5).map(s => [s, s]) },
  { k: 'value', label: 'Valor da causa (R$)', type: 'number' }, { k: 'next_deadline', label: 'Próximo prazo', type: 'date' }, { k: 'responsible', label: 'Responsável', type: 'ref', ref: 'profiles' }, { k: 'notes', label: 'Observações', type: 'textarea' }]
  return <>
    <Crud table="processes" select="*,clients(name),profiles(name)" order="next_deadline" asc title="processo" fields={f} defaults={{ status: 'ativo' }} searchKeys={['number', 'court', 'opposing_party', 'area']}
      cols={[{ k: 'number', label: 'Processo', render: r => <b>{r.number || '—'}</b> }, { k: 'c', label: 'Cliente', render: r => r.clients?.name || '—' }, { k: 'area', label: 'Área' },
      { k: 'status', label: 'Situação', render: r => tag(r.status) }, { k: 'next_deadline', label: 'Próximo prazo', render: r => r.next_deadline ? <span className={'tag ' + (new Date(r.next_deadline) < new Date(Date.now() + 3 * 864e5) ? 't-b' : 't-n')}>{dt(r.next_deadline)}</span> : '—' },
      { k: 'p', label: 'Responsável', render: r => r.profiles?.name || '—' }]}
      extra={r => <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}><button className="btn o sm" onClick={() => setAnd(r)}>Andamentos</button><button className="btn o sm" onClick={() => setDoc(r)}>Documentos</button></div>} />
    {doc && <Documentos processId={doc.id} title={doc.number || 'processo'} close={() => setDoc(null)} />}
    {and && <Andamentos p={and} close={() => setAnd(null)} />}
  </>
}

export function Agenda() {
  const [all, setAll] = useState(false)
  const KIND: [string, string][] = [['consulta', 'Consulta'], ['audiencia', 'Audiência'], ['prazo', 'Prazo'], ['reuniao', 'Reunião'], ['outro', 'Outro']]
  const f: Field[] = [{ k: 'title', label: 'Título', required: true, full: true }, { k: 'kind', label: 'Tipo', type: 'select', options: KIND }, { k: 'starts_at', label: 'Data e hora', type: 'datetime', required: true },
  { k: 'client_id', label: 'Cliente', type: 'ref', ref: 'clients' }, { k: 'process_id', label: 'Processo', type: 'ref', ref: 'processes' }, { k: 'responsible', label: 'Responsável', type: 'ref', ref: 'profiles' },
  { k: 'done', label: 'Concluído', type: 'select', options: [['false', 'Não'], ['true', 'Sim']] }, { k: 'notes', label: 'Observações', type: 'textarea' }]
  return <>
    <div className="row" style={{ marginBottom: 12 }}><button className={'btn sm ' + (all ? 'o' : '')} onClick={() => setAll(false)}>Próximos</button><button className={'btn sm ' + (all ? '' : 'o')} onClick={() => setAll(true)}>Todos</button></div>
    <Crud key={String(all)} table="events" select="*,clients(name),profiles(name)" order="starts_at" asc title="compromisso" fields={f} defaults={{ kind: 'consulta', done: 'false' }} searchKeys={['title']}
      filter={q => all ? q : q.gte('starts_at', new Date(Date.now() - 864e5).toISOString())}
      cols={[{ k: 'starts_at', label: 'Quando', render: r => <b>{dth(r.starts_at)}</b> }, { k: 'title', label: 'Compromisso' }, { k: 'kind', label: 'Tipo', render: r => <span className="tag t-g">{r.kind}</span> },
      { k: 'c', label: 'Cliente', render: r => r.clients?.name || '—' }, { k: 'p', label: 'Responsável', render: r => r.profiles?.name || '—' }, { k: 'done', label: '', render: r => r.done ? <span className="tag t-ok">feito</span> : '' }]} />
  </>
}

export function Contratos() {
  const f: Field[] = [{ k: 'title', label: 'Título', required: true, full: true }, { k: 'client_id', label: 'Cliente', type: 'ref', ref: 'clients' },
  { k: 'kind', label: 'Tipo', type: 'select', options: [['honorarios', 'Honorários'], ['exito', 'Êxito'], ['assessoria', 'Assessoria mensal'], ['outro', 'Outro']] },
  { k: 'value', label: 'Valor (R$)', type: 'number' }, { k: 'status', label: 'Situação', type: 'select', options: [['rascunho', 'Rascunho'], ['enviado', 'Enviado'], ['assinado', 'Assinado'], ['cancelado', 'Cancelado']] },
  { k: 'content', label: 'Texto do contrato (pode ser gerado no Assistente IA)', type: 'textarea' }]
  return <Crud table="contracts" select="*,clients(name)" title="contrato" fields={f} defaults={{ status: 'rascunho', kind: 'honorarios' }} searchKeys={['title']}
    cols={[{ k: 'title', label: 'Contrato', render: r => <b>{r.title}</b> }, { k: 'c', label: 'Cliente', render: r => r.clients?.name || '—' }, { k: 'value', label: 'Valor', render: r => brl(r.value) },
    { k: 'status', label: 'Situação', render: r => tag(r.status) }, { k: 'created_at', label: 'Criado', render: r => dt(r.created_at) }]}
    extra={(r, reload) => r.status === 'assinado' && r.value ? <button className="btn o sm" onClick={async () => {
      const { error } = await sb.from('transactions').insert({ kind: 'receita', category: 'Honorários', description: r.title, amount: r.value, client_id: r.client_id, contract_id: r.id })
      alert(error ? error.message : 'Lançado em Financeiro como conta a receber.'); reload()
    }}>Lançar no financeiro</button> : null} />
}
