import { useEffect, useState } from 'react'
import { sb, callFn, FN_URL } from '../supabase'
export default function Config() {
  const [m, setM] = useState<any>(null); const [g, setG] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { sb.from('agency_settings').select('key,value').in('key', ['meta', 'google']).then(({ data }) => { setM(data?.find(x => x.key === 'meta')?.value || {}); setG(data?.find(x => x.key === 'google')?.value || { conversion_names: {} }) }) }, [])
  if (!m || !g) return <div className="empty">Carregando…</div>
  const save = async () => { const r = await sb.from('agency_settings').upsert([{ key: 'meta', value: m, updated_at: new Date().toISOString() }, { key: 'google', value: g, updated_at: new Date().toISOString() }]); setMsg(r.error ? r.error.message : 'Salvo.') }
  const F = (k: string, label: string, ph = '', type = 'text') => <div className="fld"><label>{label}</label><input className="inp" type={type} placeholder={ph} value={m[k] || ''} onChange={e => setM({ ...m, [k]: e.target.value.trim() })} autoComplete="off" /></div>
  return <div style={{ display: 'grid', gap: 14 }}>
    <div className="card"><h3>Meta (Facebook / Instagram)</h3><div className="form">
      {F('dataset_id', 'ID do Dataset / Pixel', '1234567890')}{F('token', 'Token de acesso (API de Conversões + anúncios)', '••••', 'password')}
      {F('waba_id', 'ID da conta do WhatsApp Business (WABA)', 'necessário para anúncios de clique p/ WhatsApp')}{F('ad_account_id', 'ID da conta de anúncios', 'act_123…')}
      {F('test_code', 'Código de evento de teste (opcional)', 'TEST1234')}</div>
      <p style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 10 }}>O token fica guardado só para a agência; a equipe do cliente não tem acesso.</p></div>
    <div className="card"><h3>Google Ads · nomes das ações de conversão</h3><div className="form">{['Lead', 'QualifiedLead', 'Schedule', 'Purchase'].map(ev => <div className="fld" key={ev}><label>{ev}</label>
      <input className="inp" value={g.conversion_names?.[ev] || ''} onChange={e => setG({ ...g, conversion_names: { ...g.conversion_names, [ev]: e.target.value } })} /></div>)}</div>
      <p style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 10 }}>Crie no Google Ads ações de conversão do tipo "Importação → cliques" com estes mesmos nomes. Deixe em branco o que não quiser enviar.</p></div>
    {msg && <div className="note">{msg}</div>}
    <div className="row"><button className="btn o" disabled={busy} onClick={async () => { setBusy(true); try { const r = await callFn('norttrack', { action: 'gastos' }); setMsg(r.erro || r.aviso || `Gastos atualizados (${r.salvos} linhas).`) } catch (e: any) { setMsg(e.message) } setBusy(false) }}>{busy ? 'Buscando…' : 'Atualizar gastos da Meta agora'}</button><span className="sp" /><button className="btn g" onClick={save}>Salvar</button></div>
    <div className="card"><h3>Webhook do WhatsApp</h3><div className="code">{FN_URL}/whatsapp</div></div>
  </div>
}
