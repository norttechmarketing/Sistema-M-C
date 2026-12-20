import { useState } from 'react'
import { Crud, Field } from '../ui'
import { sb } from '../supabase'
import { brl, dt, today } from '../util'
export default function Financeiro() {
  const [rows, setRows] = useState<any[]>([]); const [mes, setMes] = useState(today().slice(0, 7))
  const m = rows.filter(r => (r.paid_at || r.due_date).slice(0, 7) === mes)
  const sum = (f: (r: any) => boolean) => m.filter(f).reduce((a, r) => a + Number(r.amount), 0)
  const rec = sum(r => r.kind === 'receita' && r.paid_at), desp = sum(r => r.kind === 'despesa' && r.paid_at)
  const aRec = rows.filter(r => r.kind === 'receita' && !r.paid_at).reduce((a, r) => a + Number(r.amount), 0)
  const atr = rows.filter(r => !r.paid_at && r.due_date < today()).length
  const f: Field[] = [{ k: 'kind', label: 'Tipo', type: 'select', options: [['receita', 'Receita'], ['despesa', 'Despesa']], required: true }, { k: 'description', label: 'Descrição', required: true },
  { k: 'category', label: 'Categoria', type: 'select', options: ['Honorários', 'Êxito', 'Assessoria', 'Pessoal', 'Aluguel', 'Marketing', 'Sistemas', 'Impostos', 'Custas processuais', 'Outros'].map(c => [c, c]) },
  { k: 'amount', label: 'Valor (R$)', type: 'number', required: true }, { k: 'due_date', label: 'Vencimento', type: 'date', required: true }, { k: 'paid_at', label: 'Pago / recebido em', type: 'date' },
  { k: 'client_id', label: 'Cliente', type: 'ref', ref: 'clients' }]
  return <>
    <div className="row" style={{ marginBottom: 12 }}><b>Mês:</b><input className="inp" type="month" style={{ width: 170 }} value={mes} onChange={e => setMes(e.target.value)} /></div>
    <div className="kpis">
      <div className="kpi"><small>Recebido no mês</small><b className="up">{brl(rec)}</b></div><div className="kpi"><small>Pago no mês</small><b className="dn">{brl(desp)}</b></div>
      <div className="kpi"><small>Resultado do mês</small><b>{brl(rec - desp)}</b></div><div className="kpi"><small>A receber (total)</small><b>{brl(aRec)}</b></div>
      <div className="kpi"><small>Lançamentos atrasados</small><b className={atr ? 'dn' : ''}>{atr}</b></div></div>
    <Crud table="transactions" select="*,clients(name)" order="due_date" title="lançamento" fields={f} onRows={setRows} defaults={{ kind: 'receita', due_date: today() }} searchKeys={['description', 'category']}
      cols={[{ k: 'due_date', label: 'Vencimento', render: r => dt(r.due_date) }, { k: 'description', label: 'Descrição', render: r => <b>{r.description}</b> }, { k: 'category', label: 'Categoria' },
      { k: 'c', label: 'Cliente', render: r => r.clients?.name || '—' }, { k: 'amount', label: 'Valor', render: r => <b className={r.kind === 'receita' ? 'up' : 'dn'}>{r.kind === 'despesa' ? '− ' : ''}{brl(r.amount)}</b> },
      { k: 's', label: 'Situação', render: r => r.paid_at ? <span className="tag t-ok">{r.kind === 'receita' ? 'recebido' : 'pago'} {dt(r.paid_at)}</span> : r.due_date < today() ? <span className="tag t-b">atrasado</span> : <span className="tag t-w">em aberto</span> }]}
      extra={(r, reload) => !r.paid_at ? <button className="btn o sm" onClick={async () => { await sb.from('transactions').update({ paid_at: today() }).eq('id', r.id); reload() }}>Baixar</button>
        : r.kind === 'receita' ? <button className="btn o sm" onClick={async () => {
          const { error } = await sb.from('invoices').insert({ client_id: r.client_id, description: r.description, amount: r.amount, transaction_id: r.id })
          alert(error ? error.message : 'Nota fiscal criada como pendente em Notas fiscais.')
        }}>Gerar nota</button> : null} />
  </>
}
