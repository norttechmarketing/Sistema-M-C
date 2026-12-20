import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import type { Profile } from '../App'
const ROLES = [['admin', 'Administrador'], ['advogado', 'Advogado'], ['atendente', 'Atendente'], ['financeiro', 'Financeiro']]
export default function Config({ me }: { me: Profile }) {
  const [team, setTeam] = useState<any[]>([]); const [err, setErr] = useState('')
  const load = () => sb.from('profiles').select('*').order('created_at').then(({ data }) => setTeam(data || []))
  useEffect(() => { load() }, [])
  const admin = me.role === 'admin'
  async function up(id: string, v: any) { const { error } = await sb.from('profiles').update(v).eq('id', id); if (error) setErr(error.message); load() }
  return <div style={{ display: 'grid', gap: 14 }}>
    <div className="card"><h3>Equipe e permissões <small>{admin ? 'novos cadastros entram bloqueados até você liberar' : 'somente o administrador altera'}</small></h3>
      {err && <div className="err">{err}</div>}
      <div className="tbl"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Função</th><th>Acesso</th></tr></thead><tbody>{team.map(p => <tr key={p.id}>
        <td><b>{p.name}</b></td><td>{p.email}</td>
        <td><select className="inp" style={{ width: 160 }} disabled={!admin || p.id === me.id} value={p.role} onChange={e => up(p.id, { role: e.target.value })}>{ROLES.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></td>
        <td>{p.id === me.id ? <span className="tag t-ok">você</span> : <button className={'btn sm ' + (p.active ? 'r' : 'g')} disabled={!admin} onClick={() => up(p.id, { active: !p.active })}>{p.active ? 'Bloquear' : 'Liberar acesso'}</button>}</td></tr>)}</tbody></table></div></div>
    <div className="card"><h3>Integrações</h3>
      {[['WhatsApp Business (API oficial da Meta)', 'Segredos WA_TOKEN, WA_PHONE_ID e WA_VERIFY_TOKEN no Supabase; webhook: /functions/v1/whatsapp'],
      ['Assistente jurídico IA', 'Segredo ANTHROPIC_API_KEY no Supabase'],
      ['Meta — API de Conversões', 'Segredos META_PIXEL_ID e META_CAPI_TOKEN (próxima etapa)'],
      ['Google Ads — conversões offline', 'Conta do Google Ads com conversões por GCLID (próxima etapa)'],
      ['Nota fiscal de serviço (NFS-e)', 'Emissor (Focus NFe, eNotas ou Asaas) + certificado digital A1 (próxima etapa)']].map(([a, b]) =>
        <div key={a} style={{ padding: '10px 0', borderBottom: '1px solid #f0ece3' }}><b>{a}</b><br /><small style={{ color: 'var(--mut)' }}>{b}</small></div>)}</div>
  </div>
}
