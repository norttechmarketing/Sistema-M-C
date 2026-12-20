import { Crud } from '../ui'
import { brl, dth } from '../util'
const S: Record<string, string> = { pendente: 't-w', enviado: 't-ok', ignorado: 't-n', erro: 't-b' }
const EV: Record<string, string> = { Lead: 'Lead', QualifiedLead: 'Lead qualificado', Schedule: 'Consulta agendada', Purchase: 'Contrato fechado' }
export default function Conversoes() {
  return <>
    <div className="note" style={{ marginBottom: 14 }}>Cada vez que um lead vindo de anúncio avança no funil, o sistema registra aqui o evento para a plataforma de origem: Meta (API de Conversões) ou Google Ads (conversão offline pelo GCLID). O envio automático começa quando as credenciais forem configuradas; até lá os eventos ficam como “pendente”, sem perda.</div>
    <Crud table="conversion_events" select="*,leads(name)" title="evento" fields={[]} searchKeys={['event', 'platform']}
      cols={[{ k: 'created_at', label: 'Quando', render: r => dth(r.created_at) }, { k: 'l', label: 'Lead', render: r => <b>{r.leads?.name || '—'}</b> },
      { k: 'platform', label: 'Plataforma', render: r => <span className={'tag ' + (r.platform === 'meta' ? 't-meta' : 't-goo')}>{r.platform === 'meta' ? 'Meta' : 'Google Ads'}</span> },
      { k: 'event', label: 'Evento', render: r => EV[r.event] || r.event }, { k: 'value', label: 'Valor', render: r => r.value ? brl(r.value) : '—' },
      { k: 'status', label: 'Situação', render: r => <span className={'tag ' + S[r.status]}>{r.status}{r.error ? ' · ' + r.error : ''}</span> }]} />
  </>
}
