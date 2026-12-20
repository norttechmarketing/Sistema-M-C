import { useEffect, useRef, useState } from 'react'
import { sb, callFn } from '../supabase'
import { Field, Form, Modal } from '../ui'
import { dth } from '../util'
import Chamada, { Streams } from '../Chamada'
const ST: Record<string, string> = { agendada: 't-bl', em_andamento: 't-w', encerrada: 't-ok', cancelada: 't-n' }
const linkCliente = (room: string) => location.origin + '/sala/' + room
const pick = (list: string[]) => list.find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t))

export default function Reunioes() {
  const [rows, setRows] = useState<any[] | null>(null); const [nova, setNova] = useState(false); const [sala, setSala] = useState<any>(null); const [ata, setAta] = useState<any>(null)
  const load = () => sb.from('meetings').select('*,clients(name),profiles(name)').order('starts_at', { ascending: false }).limit(300).then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [])
  const f: Field[] = [{ k: 'title', label: 'Assunto', required: true, full: true }, { k: 'client_id', label: 'Cliente', type: 'ref', ref: 'clients' }, { k: 'starts_at', label: 'Data e hora', type: 'datetime', required: true }]
  if (sala) return <Sala m={sala} close={() => { setSala(null); load() }} />
  return <div className="card">
    <div className="row" style={{ marginBottom: 12 }}><small style={{ color: 'var(--mut)' }}>Videochamada pelo navegador, com anotações e gravação. A ata gerada pela IA fica na ficha do cliente e é usada pelo Assistente jurídico.</small><span className="sp" />
      <button className="btn g" onClick={() => setNova(true)}>+ Nova reunião</button></div>
    {!rows ? <div className="empty">Carregando…</div> : !rows.length ? <div className="empty">Nenhuma reunião ainda.</div> :
      <div className="tbl"><table><thead><tr><th>Quando</th><th>Assunto</th><th>Cliente</th><th>Situação</th><th /></tr></thead><tbody>{rows.map(r => <tr key={r.id}>
        <td><b>{dth(r.starts_at)}</b></td><td>{r.title}</td><td>{r.clients?.name || '—'}</td><td><span className={'tag ' + ST[r.status]}>{r.status.replace('_', ' ')}</span>{r.summary && <span className="tag t-g" style={{ marginLeft: 4 }}>ata</span>}</td>
        <td><div className="row" style={{ flexWrap: 'nowrap', gap: 6, justifyContent: 'flex-end' }}>
          {r.status !== 'encerrada' && r.status !== 'cancelada' && <>
            <button className="btn o sm" onClick={() => { navigator.clipboard.writeText(linkCliente(r.room)); alert('Link do cliente copiado:\n' + linkCliente(r.room)) }}>Copiar link do cliente</button>
            <button className="btn sm g" onClick={() => setSala(r)}>Entrar</button></>}
          <button className="btn o sm" onClick={() => setAta(r)}>{r.status === 'encerrada' ? 'Ata e gravação' : 'Anotações'}</button></div></td></tr>)}</tbody></table></div>}
    {nova && <Modal title="Nova reunião" onClose={() => setNova(false)}><Form fields={f} value={{ starts_at: new Date().toISOString() }} onCancel={() => setNova(false)} onSave={async v => {
      const { data: ev } = await sb.from('events').insert({ title: 'Reunião: ' + v.title, kind: 'reuniao', starts_at: v.starts_at, client_id: v.client_id }).select('id').single()
      const { error } = await sb.from('meetings').insert({ ...v, event_id: ev?.id }); if (error) return error.message; setNova(false); load(); return null
    }} /></Modal>}
    {ata && <Ata m={ata} close={() => { setAta(null); load() }} />}
  </div>
}

function Ata({ m, close }: { m: any; close: () => void }) {
  const [d, setD] = useState<any>(m); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [video, setVideo] = useState('')
  useEffect(() => { if (m.recording_path) sb.storage.from('reunioes').createSignedUrl(m.recording_path, 3600).then(({ data }) => data && setVideo(data.signedUrl)) }, [])
  async function gerar() { setBusy(true); setErr(''); try { const r = await callFn('reuniao-ia', { meeting_id: m.id }); setD((x: any) => ({ ...x, ...r })) } catch (e: any) { setErr(e.message); const { data } = await sb.from('meetings').select('*').eq('id', m.id).single(); if (data) setD((x: any) => ({ ...x, ...data })) } setBusy(false) }
  return <Modal title={m.title} onClose={close}>
    {video && <video src={video} controls style={{ width: '100%', borderRadius: 12, background: '#000', marginBottom: 12 }} />}
    <div className="fld"><label>Anotações</label><textarea className="inp" style={{ minHeight: 120 }} value={d.notes || ''} onChange={e => setD({ ...d, notes: e.target.value })} onBlur={() => sb.from('meetings').update({ notes: d.notes }).eq('id', m.id)} /></div>
    <div className="row" style={{ margin: '12px 0' }}><b>Ata da IA</b>{d.ai_status && <span className="tag t-n">{d.ai_status}</span>}<span className="sp" /><button className="btn g sm" disabled={busy} onClick={gerar}>{busy ? 'Gerando…' : d.summary ? 'Gerar de novo' : 'Gerar ata com IA'}</button></div>
    {err && <div className="err" style={{ marginBottom: 10 }}>{err}</div>}
    {d.summary ? <div className="doc" style={{ maxHeight: 360 }}>{d.summary}</div> : <div className="empty" style={{ padding: 14 }}>Ainda sem ata.</div>}
    {d.transcript && <details style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Transcrição completa</summary><div className="doc" style={{ maxHeight: 300, fontSize: 14, marginTop: 8 }}>{d.transcript}</div></details>}
  </Modal>
}

function Sala({ m, close }: { m: any; close: () => void }) {
  const [notes, setNotes] = useState(m.notes || ''); const [rec, setRec] = useState(false); const [msg, setMsg] = useState(''); const [saving, setSaving] = useState(false)
  const streams = useRef<Streams>({ local: null, remote: null }); const recs = useRef<{ v?: MediaRecorder; a?: MediaRecorder; chunksV: Blob[]; chunksA: Blob[]; stop?: () => void }>({ chunksV: [], chunksA: [] })
  useEffect(() => { sb.from('meetings').update({ status: 'em_andamento' }).eq('id', m.id) }, [])
  useEffect(() => { const t = setTimeout(() => sb.from('meetings').update({ notes }).eq('id', m.id), 800); return () => clearTimeout(t) }, [notes])
  function iniciarGravacao() {
    const { local, remote } = streams.current; if (!local) return setMsg('Câmera ainda não abriu.')
    if (!confirm('Avise o cliente: a reunião será gravada (LGPD). Iniciar gravação?')) return
    const ac = new AudioContext(); const dest = ac.createMediaStreamDestination()
    ;[local, remote].forEach(s => s?.getAudioTracks().length && ac.createMediaStreamSource(s).connect(dest))
    // vídeo: cliente em tela cheia + advogado no canto
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const g = cv.getContext('2d')!
    const vr = document.createElement('video'), vl = document.createElement('video'); [vr, vl].forEach(v => { v.muted = true; v.playsInline = true })
    if (remote) { vr.srcObject = remote; vr.play() }; vl.srcObject = local; vl.play()
    const draw = () => { g.fillStyle = '#111'; g.fillRect(0, 0, 1280, 720); if (remote && vr.videoWidth) g.drawImage(vr, 0, 0, 1280, 720); if (vl.videoWidth) g.drawImage(vl, 1280 - 330, 20, 310, 174) }
    const timer = setInterval(draw, 1000 / 15)
    const mix = new MediaStream([...cv.captureStream(15).getVideoTracks(), ...dest.stream.getAudioTracks()])
    const vt = pick(['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']), at = pick(['audio/webm;codecs=opus', 'audio/mp4'])
    const r = recs.current; r.chunksV = []; r.chunksA = []
    if (vt) { r.v = new MediaRecorder(mix, { mimeType: vt, videoBitsPerSecond: 900_000 }); r.v.ondataavailable = e => e.data.size && r.chunksV.push(e.data); r.v.start(5000) }
    if (at) { r.a = new MediaRecorder(dest.stream, { mimeType: at, audioBitsPerSecond: 32_000 }); r.a.ondataavailable = e => e.data.size && r.chunksA.push(e.data); r.a.start(5000) }
    r.stop = () => { clearInterval(timer); ac.close() }
    setRec(true)
  }
  const parar = () => new Promise<void>(res => { const r = recs.current; let n = [r.v, r.a].filter(x => x && x.state !== 'inactive').length; if (!n) return res()
    ;[r.v, r.a].forEach(x => { if (x && x.state !== 'inactive') { x.onstop = () => { if (--n === 0) { r.stop?.(); res() } }; x.stop() } }); setRec(false) })
  async function encerrar() {
    setSaving(true); setMsg('Salvando…')
    await parar(); const r = recs.current; const up: any = { status: 'encerrada', notes }
    if (r.chunksV.length) { const t = r.v!.mimeType.split(';')[0]; const p = `${m.id}/reuniao.${t.includes('mp4') ? 'mp4' : 'webm'}`; setMsg('Enviando gravação…'); const { error } = await sb.storage.from('reunioes').upload(p, new Blob(r.chunksV, { type: t }), { upsert: true, contentType: t }); if (!error) up.recording_path = p }
    if (r.chunksA.length) { const t = r.a!.mimeType.split(';')[0]; const p = `${m.id}/audio.${t.includes('mp4') ? 'm4a' : 'webm'}`; const { error } = await sb.storage.from('reunioes').upload(p, new Blob(r.chunksA, { type: t }), { upsert: true, contentType: t }); if (!error) up.audio_path = p }
    await sb.from('meetings').update(up).eq('id', m.id)
    if (up.audio_path || notes.trim()) { setMsg('Gerando ata com IA…'); try { await callFn('reuniao-ia', { meeting_id: m.id }) } catch { } }
    close()
  }
  return <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 340px', gap: 14, height: 'calc(100vh - 64px - 44px)' }} className="sala">
    <Chamada room={m.room} isHost recording={rec} onStreams={s => (streams.current = s)} onLeave={encerrar} />
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ marginBottom: 0 }}>{m.title}</h3><small style={{ color: 'var(--mut)' }}>{m.clients?.name || 'Sem cliente'} · link do cliente:</small>
      <button className="btn o sm" onClick={() => navigator.clipboard.writeText(linkCliente(m.room))}>Copiar link</button>
      <button className={'btn ' + (rec ? 'r' : '')} disabled={saving} onClick={() => rec ? parar() : iniciarGravacao()}>{rec ? '■ Parar gravação' : '● Gravar reunião'}</button>
      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--mut)' }}>Anotações (salvas automaticamente)</label>
      <textarea className="inp" style={{ flex: 1, minHeight: 160 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Fatos, documentos pedidos, combinados…" />
      {msg && <div className="note">{msg}</div>}
      <button className="btn g" disabled={saving} onClick={encerrar}>Encerrar e salvar</button>
    </div>
  </div>
}
