import { useEffect, useState } from 'react'
import { Crud, Field } from '../ui'
import { sb } from '../supabase'
import { brl, dt } from '../util'
const S: Record<string, string> = { pendente: 't-w', emitida: 't-ok', cancelada: 't-b', erro: 't-b' }
export default function Notas() {
  const [cfg, setCfg] = useState<any>(null)
  useEffect(() => { sb.from('settings').select('value').eq('key', 'nfse').maybeSingle().then(({ data }) => setCfg(data?.value || {})) }, [])
  const f: Field[] = [{ k: 'client_id', label: 'Tomador (cliente)', type: 'ref', ref: 'clients', required: true }, { k: 'description', label: 'Descrição do serviço', required: true, full: true },
  { k: 'service_code', label: 'Código do serviço (LC 116)' }, { k: 'amount', label: 'Valor (R$)', type: 'number', required: true }, { k: 'iss_rate', label: 'Alíquota ISS (%)', type: 'number' },
  { k: 'number', label: 'Número da nota' }, { k: 'status', label: 'Situação', type: 'select', options: Object.keys(S).map(s => [s, s]) }, { k: 'pdf_url', label: 'Link do PDF', full: true }]
  return <>
    {cfg && !cfg.provider && <div className="note" style={{ marginBottom: 14 }}>A emissão automática na prefeitura ainda não está ligada. Por enquanto as notas ficam registradas aqui e são emitidas no portal da prefeitura; depois informe o número e o PDF. Para automatizar, configure o emissor (Focus NFe, eNotas ou Asaas) e o certificado digital em Configurações.</div>}
    <Crud table="invoices" select="*,clients(name)" title="nota fiscal" fields={f} defaults={{ status: 'pendente', service_code: '17.14', iss_rate: 2 }} searchKeys={['number', 'description']}
      cols={[{ k: 'number', label: 'Nº', render: r => r.number || '—' }, { k: 'c', label: 'Tomador', render: r => <b>{r.clients?.name || '—'}</b> }, { k: 'description', label: 'Serviço' },
      { k: 'amount', label: 'Valor', render: r => brl(r.amount) }, { k: 'iss', label: 'ISS', render: r => brl(Number(r.amount) * Number(r.iss_rate || 0) / 100) },
      { k: 'status', label: 'Situação', render: r => <span className={'tag ' + S[r.status]}>{r.status}</span> }, { k: 'issued_at', label: 'Emissão', render: r => dt(r.issued_at) },
      { k: 'pdf', label: '', render: r => r.pdf_url ? <a href={r.pdf_url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ color: '#7a5a20', fontWeight: 700 }}>PDF</a> : '' }]}
      extra={(r, reload) => r.status === 'pendente' ? <button className="btn o sm" onClick={async () => {
        const n = prompt('Número da nota emitida na prefeitura:'); if (!n) return
        await sb.from('invoices').update({ status: 'emitida', number: n, issued_at: new Date().toISOString() }).eq('id', r.id); reload()
      }}>Marcar emitida</button> : null} />
  </>
}
