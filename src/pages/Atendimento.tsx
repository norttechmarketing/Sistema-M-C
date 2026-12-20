import { useEffect, useRef, useState } from 'react'
import { sb, FN_URL, callFn } from '../supabase'
import { dth, initials } from '../util'
import { Modal } from '../ui'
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
  async function send() {
    if (!txt.trim() || !sel) return; setBusy(true); setErr('')
    const { data: s } = await sb.auth.getSession()
    const r = await fetch(FN_URL + '/whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session?.access_token }, body: JSON.stringify({ conversation_id: sel.id, body: txt.trim() }) }).catch(() => null)
    const j = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    if (!r || !r.ok) return setErr(j.error || 'Não foi possível enviar.')
    setTxt(''); loadM(sel.id); loadC()
  }
  return <>
    <div className={'wa' + (sel ? ' chat' : '')}>
      <div className="wl">
        <div className="row" style={{ padding: 12, borderBottom: '1px solid #eee' }}><b>Conversas</b><span className="sp" /><button className="btn sm g" onClick={() => setNova(true)}>+ Nova</button></div>
        {!convs ? <div className="empty">Carregando…</div> : !convs.length ? <div className="empty">Nenhuma conversa ainda. Elas aparecem aqui quando o WhatsApp oficial estiver conectado.</div> :
          convs.map(c => <div key={c.id} className={'wc' + (sel?.id === c.id ? ' on' : '')} onClick={() => setSel(c)}>
            <div className="av" style={{ width: 44, height: 44 }}>{initials(c.name || c.phone)}</div>
            <div className="x"><b>{c.name || c.phone}<small>{dth(c.last_message_at)}</small></b>
              <p>{c.leads?.stage ? <span className="tag t-g" style={{ marginRight: 6 }}>{c.leads.stage}</span> : null}{c.phone}{c.unread ? <span className="tag t-ok" style={{ marginLeft: 6 }}>{c.unread}</span> : null}</p></div></div>)}
      </div>
      <div className="cv">{!sel ? <div className="empty" style={{ margin: 'auto' }}>Selecione uma conversa</div> : <>
        <div className="cvh"><button className="menu-btn" onClick={() => setSel(null)}>‹</button><div className="av">{initials(sel.name || sel.phone)}</div><div><b>{sel.name || sel.phone}</b><small style={{ display: 'block', color: '#667781' }}>{sel.phone}{sel.profiles?.name ? ' · ' + sel.profiles.name : ''}</small></div><span className="sp" />
          <button className="btn sm g" disabled={aiBusy} onClick={async () => { setAiBusy(true); setErr(''); try { setAi(await callFn('analise', { conversation_id: sel.id })); loadC() } catch (e: any) { setErr(e.message) } setAiBusy(false) }}>{aiBusy ? 'Analisando…' : '✦ Analisar com IA'}</button></div>
        {ai && <div style={{ background: '#fffdf5', borderBottom: '1px solid #f1e2b6', padding: '10px 16px', fontSize: 13 }}>
          <div className="row">{ai.score != null && <span className="tag t-g">nota {ai.score}</span>}{ai.sentimento && <span className="tag t-n">{ai.sentimento}</span>}{ai.intencao && <span className="tag t-n">{ai.intencao}</span>}<span className="sp" /><button className="btn o sm" onClick={() => setAi(null)}>fechar</button></div>
          {ai.resumo && <p style={{ marginTop: 6 }}><b>Resumo:</b> {ai.resumo}</p>}{ai.proximo_passo && <p><b>Próximo passo:</b> {ai.proximo_passo}</p>}
          {ai.sugestao && <p style={{ marginTop: 4 }}><b>Sugestão de resposta:</b> “{ai.sugestao}” <button className="btn o sm" onClick={() => setTxt(ai.sugestao)}>Usar</button></p>}</div>}
        <div className="msgs">{msgs.map(m => <div key={m.id} className={'m ' + m.direction}>{m.body}<small>{dth(m.created_at)}{m.direction === 'out' ? ' · ' + m.status : ''}</small></div>)}<div ref={end} /></div>
        {err && <div className="err" style={{ margin: '0 14px 8px' }}>{err}</div>}
        <div className="cmp"><input className="inp" placeholder="Digite uma mensagem" value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
          <button className="btn g" disabled={busy || !txt.trim()} onClick={send}>Enviar</button></div></>}</div>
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
