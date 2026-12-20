import { useEffect, useRef, useState } from 'react'
import { sb, callFn } from '../supabase'
import { dth, initials } from '../util'
import { Modal } from '../ui'
const urlCache: Record<string, string> = {}
function Midia({ m }: { m: any }) {
  const [url, setUrl] = useState(urlCache[m.media_path] || '')
  useEffect(() => { if (!url && m.media_path) sb.storage.from('whatsapp').createSignedUrl(m.media_path, 3600).then(({ data }) => { if (data) { urlCache[m.media_path] = data.signedUrl; setUrl(data.signedUrl) } }) }, [m.media_path])
  if (!m.media_path) return null
  if (!url) return <div style={{ color: '#667781', fontSize: 12 }}>carregando arquivo…</div>
  const t = m.media_type
  if (t === 'image' || t === 'sticker') return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 6, display: 'block', marginBottom: 4 }} /></a>
  if (t === 'audio') return <audio controls preload="metadata" src={url} style={{ width: 260, maxWidth: '100%' }} />
  if (t === 'video') return <video controls preload="metadata" src={url} style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 6 }} />
  return <a href={url} target="_blank" rel="noreferrer" style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(0,0,0,.05)', borderRadius: 6, padding: '8px 10px', marginBottom: 4 }}>📄 <b style={{ fontSize: 13 }}>{m.media_name || 'Documento'}</b></a>
}
const tipoDe = (mime: string) => mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'document'
const REC = typeof MediaRecorder !== 'undefined' ? ['audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) : undefined

export default function Atendimento() {
  const [convs, setConvs] = useState<any[] | null>(null); const [sel, setSel] = useState<any>(null); const [msgs, setMsgs] = useState<any[]>([])
  const [txt, setTxt] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [nova, setNova] = useState(false)
  const end = useRef<HTMLDivElement>(null); const [ai, setAi] = useState<any>(null); const [aiBusy, setAiBusy] = useState(false)
  const loadC = () => sb.from('conversations').select('*,leads(name,stage,score,ai_summary,ai_next),profiles(name)').order('last_message_at', { ascending: false }).limit(300).then(({ data }) => setConvs(data || []))
  const loadM = (id: string) => sb.from('messages').select('*').eq('conversation_id', id).order('created_at').limit(500).then(({ data }) => setMsgs(data || []))
  useEffect(() => {
    loadC()
    const ch = sb.channel('wa').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p: any) => { loadC(); if (p.new?.conversation_id === selRef.current) loadM(selRef.current!) }).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [])
  const selRef = useRef<string | null>(null)
  useEffect(() => { setAi(sel?.ai_suggestion ? { sugestao: sel.ai_suggestion, resumo: sel.leads?.ai_summary, proximo_passo: sel.leads?.ai_next, score: sel.leads?.score } : null); selRef.current = sel?.id || null; if (sel) { loadM(sel.id); if (sel.unread) sb.from('conversations').update({ unread: 0 }).eq('id', sel.id).then(loadC) } }, [sel?.id])
  useEffect(() => { end.current?.scrollIntoView() }, [msgs.length])
  async function send(file?: Blob, name?: string) {
    if ((!txt.trim() && !file) || !sel) return; setBusy(true); setErr('')
    try {
      let extra: any = {}
      if (file) {
        if (file.size > 100e6) throw new Error('Arquivo acima de 100 MB.')
        const mime = (file.type || 'application/octet-stream').split(';')[0]
        const path = `out/${sel.id}/${crypto.randomUUID()}-${(name || 'arquivo').replace(/[^\w.\-]+/g, '_')}`
        const { error } = await sb.storage.from('whatsapp').upload(path, file, { contentType: mime }); if (error) throw new Error(error.message)
        extra = { media_path: path, media_type: tipoDe(mime), media_name: name }
      }
      await callFn('whatsapp', { conversation_id: sel.id, body: txt.trim(), ...extra })
      setTxt(''); loadM(sel.id); loadC()
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  const recRef = useRef<MediaRecorder | null>(null); const [rec, setRec] = useState(false)
  async function gravar() {
    if (rec) { recRef.current?.stop(); return }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks: Blob[] = []
      const mr = new MediaRecorder(st, { mimeType: REC }); recRef.current = mr
      mr.ondataavailable = e => chunks.push(e.data)
      mr.onstop = () => { st.getTracks().forEach(t => t.stop()); setRec(false); const type = REC!.split(';')[0]; send(new Blob(chunks, { type }), 'audio.' + (type === 'audio/ogg' ? 'ogg' : 'm4a')) }
      mr.start(); setRec(true)
    } catch { setErr('Não foi possível acessar o microfone.') }
  }
  return <>
    <div className={'wa' + (sel ? ' chat' : '')}>
      <div className="wl">
        <div className="row" style={{ padding: 12, borderBottom: '1px solid #eee' }}><b>Conversas</b><span className="sp" /><button className="btn sm g" onClick={() => setNova(true)}>+ Nova</button></div>
        {!convs ? <div className="empty">Carregando…</div> : !convs.length ? <div className="empty">Nenhuma conversa ainda. Elas aparecem aqui quando o WhatsApp oficial estiver conectado.</div> :
          convs.map(c => <div key={c.id} className={'wc' + (sel?.id === c.id ? ' on' : '')} onClick={() => setSel(c)}>
            <div className="av" style={{ width: 44, height: 44 }}>{initials(c.name || c.phone)}</div>
            <div className="x"><b>{c.name || c.phone}<small>{dth(c.last_message_at)}</small></b>
              <p>{c.ai_paused ? <span className="tag t-w" style={{ marginRight: 6 }}>humano</span> : null}{c.leads?.stage ? <span className="tag t-g" style={{ marginRight: 6 }}>{c.leads.stage}</span> : null}{c.phone}{c.unread ? <span className="tag t-ok" style={{ marginLeft: 6 }}>{c.unread}</span> : null}</p></div></div>)}
      </div>
      <div className="cv">{!sel ? <div className="empty" style={{ margin: 'auto' }}>Selecione uma conversa</div> : <>
        <div className="cvh"><button className="menu-btn" onClick={() => setSel(null)}>‹</button><div className="av">{initials(sel.name || sel.phone)}</div><div><b>{sel.name || sel.phone}</b><small style={{ display: 'block', color: '#667781' }}>{sel.phone}{sel.profiles?.name ? ' · ' + sel.profiles.name : ''}</small></div><span className="sp" />
          <button className={'btn sm ' + (sel.ai_paused ? 'o' : '')} title={sel.ai_pause_reason || ''} onClick={async () => { const v = !sel.ai_paused; await sb.from('conversations').update({ ai_paused: v, ai_pause_reason: v ? 'pausada manualmente' : null }).eq('id', sel.id); setSel({ ...sel, ai_paused: v }); loadC() }}>{sel.ai_paused ? '▶ Reativar IA' : '⏸ Pausar IA'}</button>
          <button className="btn sm g" disabled={aiBusy} onClick={async () => { setAiBusy(true); setErr(''); try { setAi(await callFn('analise', { conversation_id: sel.id })); loadC() } catch (e: any) { setErr(e.message) } setAiBusy(false) }}>{aiBusy ? 'Analisando…' : '✦ Analisar com IA'}</button></div>
        {ai && <div style={{ background: '#fffdf5', borderBottom: '1px solid #f1e2b6', padding: '10px 16px', fontSize: 13 }}>
          <div className="row">{ai.score != null && <span className="tag t-g">nota {ai.score}</span>}{ai.sentimento && <span className="tag t-n">{ai.sentimento}</span>}{ai.intencao && <span className="tag t-n">{ai.intencao}</span>}<span className="sp" /><button className="btn o sm" onClick={() => setAi(null)}>fechar</button></div>
          {ai.resumo && <p style={{ marginTop: 6 }}><b>Resumo:</b> {ai.resumo}</p>}{ai.proximo_passo && <p><b>Próximo passo:</b> {ai.proximo_passo}</p>}
          {ai.sugestao && <p style={{ marginTop: 4 }}><b>Sugestão de resposta:</b> “{ai.sugestao}” <button className="btn o sm" onClick={() => setTxt(ai.sugestao)}>Usar</button></p>}</div>}
        <div className="msgs">{msgs.map(m => <div key={m.id} className={'m ' + m.direction}><Midia m={m} />{m.body}{m.transcript && <i style={{ display: 'block', fontSize: 12.5, color: '#54656f', marginTop: 4 }}>“{m.transcript}”</i>}<small>{m.by_ai && <b style={{ color: '#7a5a20' }}>IA · </b>}{dth(m.created_at)}{m.direction === 'out' ? ' · ' + m.status : ''}</small></div>)}<div ref={end} /></div>
        {sel.ai_paused && sel.ai_pause_reason && <div className="note" style={{ margin: '0 14px 8px', fontSize: 12 }}>IA pausada nesta conversa: {sel.ai_pause_reason}</div>}
        {err && <div className="err" style={{ margin: '0 14px 8px' }}>{err}</div>}
        <div className="cmp"><label className="btn o" title="Anexar foto, vídeo, áudio ou documento" style={{ width: 40, padding: 0 }}>📎<input type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) send(f, f.name); e.target.value = '' }} /></label>
          <input className="inp" placeholder="Digite uma mensagem" value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
          {!txt.trim() && REC ? <button className={'btn ' + (rec ? 'r' : 'g')} disabled={busy} onClick={gravar} title="Gravar áudio">{rec ? '■ Parar e enviar' : '🎤'}</button>
            : <button className="btn g" disabled={busy || !txt.trim()} onClick={() => send()}>{busy ? 'Enviando…' : 'Enviar'}</button>}</div></>}</div>
    </div>
    {nova && <NovaConversa close={(c?: any) => { setNova(false); if (c) { loadC(); setSel(c) } }} />}
  </>
}
function NovaConversa({ close }: { close: (c?: any) => void }) {
  const [phone, setPhone] = useState(''); const [name, setName] = useState(''); const [err, setErr] = useState('')
  return <Modal title="Nova conversa" onClose={() => close()}>
    <div className="form"><div className="fld"><label>WhatsApp com DDD *</label><input className="inp" placeholder="47999990000" value={phone} onChange={e => setPhone(e.target.value)} /></div>
      <div className="fld"><label>Nome</label><input className="inp" value={name} onChange={e => setName(e.target.value)} /></div></div>
    {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
    <div className="row" style={{ marginTop: 16 }}><span className="sp" /><button className="btn g" onClick={async () => {
      const d = phone.replace(/\D/g, ''); if (d.length < 10) return setErr('Número inválido.')
      const full = d.startsWith('55') ? d : '55' + d
      const { data, error } = await sb.from('conversations').upsert({ phone: full, name: name || null }, { onConflict: 'phone' }).select().single()
      if (error) setErr(error.message); else close(data)
    }}>Abrir</button></div>
    <p style={{ fontSize: 12, color: 'var(--mut)', marginTop: 12 }}>Pela regra da Meta, a primeira mensagem para quem não falou com o escritório nas últimas 24h precisa ser um modelo aprovado.</p>
  </Modal>
}
