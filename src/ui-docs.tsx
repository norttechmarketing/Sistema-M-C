import { useEffect, useState } from 'react'
import { sb } from './supabase'
import { Modal } from './ui'
import { dt } from './util'
const kb = (n: number) => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'
export function Documentos({ clientId, processId, title, close }: { clientId?: string; processId?: string; title: string; close: () => void }) {
  const [list, setList] = useState<any[] | null>(null); const [busy, setBusy] = useState(''); const [err, setErr] = useState('')
  const load = () => { let q = sb.from('documents').select('*').order('created_at', { ascending: false }); q = clientId ? q.eq('client_id', clientId) : q.eq('process_id', processId!); q.then(({ data }) => setList(data || [])) }
  useEffect(load, [])
  async function up(files: FileList | null) {
    if (!files) return; setErr('')
    for (const f of Array.from(files)) {
      if (f.size > 25e6) { setErr(`${f.name}: limite de 25 MB.`); continue }
      setBusy('Enviando ' + f.name + '…')
      const path = `${clientId ? 'clientes/' + clientId : 'processos/' + processId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, '_')}`
      const { error } = await sb.storage.from('documentos').upload(path, f, { contentType: f.type || undefined })
      if (error) { setErr(error.message); continue }
      const { error: e2 } = await sb.from('documents').insert({ client_id: clientId || null, process_id: processId || null, name: f.name, path, size: f.size, mime: f.type })
      if (e2) { setErr(e2.message); await sb.storage.from('documentos').remove([path]) }
    }
    setBusy(''); load()
  }
  async function open(d: any) { const { data, error } = await sb.storage.from('documentos').createSignedUrl(d.path, 300); if (error) setErr(error.message); else window.open(data.signedUrl, '_blank') }
  async function del(d: any) { if (!confirm('Excluir ' + d.name + '?')) return; await sb.storage.from('documentos').remove([d.path]); await sb.from('documents').delete().eq('id', d.id); load() }
  return <Modal title={'Documentos · ' + title} onClose={close}>
    <label className="btn g" style={{ marginBottom: 12 }}>+ Enviar arquivos<input type="file" multiple hidden onChange={e => { up(e.target.files); e.target.value = '' }} /></label>
    {busy && <div className="note">{busy}</div>}{err && <div className="err">{err}</div>}
    {!list ? 'Carregando…' : !list.length ? <div className="empty">Nenhum documento. PDFs e imagens enviados aqui podem ser lidos pelo Assistente IA.</div> :
      <table><tbody>{list.map(d => <tr key={d.id}><td><b>{d.name}</b><br /><small style={{ color: 'var(--mut)' }}>{kb(d.size || 0)} · {dt(d.created_at)}</small></td>
        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><button className="btn o sm" onClick={() => open(d)}>Abrir</button> <button className="btn r sm" onClick={() => del(d)}>Excluir</button></td></tr>)}</tbody></table>}
  </Modal>
}
