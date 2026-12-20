import { sb } from '../supabase'
import { csv } from '../util'
const R: [string, string, string][] = [['Clientes', 'clients', '*'], ['Leads / funil', 'leads', '*'], ['Processos', 'processes', '*'], ['Andamentos', 'process_events', '*'], ['Agenda', 'events', '*'],
['Contratos', 'contracts', 'id,title,kind,value,status,signed_at,created_at'], ['Financeiro', 'transactions', '*'], ['Notas fiscais', 'invoices', '*'], ['Conversões Ads', 'conversion_events', '*']]
export default function Relatorios() {
  return <div className="kpis">{R.map(([n, t, s]) => <div className="kpi" key={t}><small>Exportar</small><b style={{ fontSize: 22 }}>{n}</b>
    <button className="btn o sm" style={{ marginTop: 10 }} onClick={async () => { const { data, error } = await sb.from(t).select(s).limit(10000); if (error) alert(error.message); else csv(n, data || []) }}>Baixar planilha (CSV)</button></div>)}</div>
}
