import { Fragment, useEffect, useRef, useState } from 'react'
import { sb, callFn } from '../supabase'
import { initials } from '../util'
import { Modal } from '../ui'
const urlCache: Record<string, string> = {}
function Midia({ m }: { m: any }) {
  const [url, setUrl] = useState(urlCache[m.media_path] || '')
  useEffect(() => { if (!url && m.media_path) sb.storage.from('whatsapp').createSignedUrl(m.media_path, 3600).then(({ data }) => { if (data) { urlCache[m.media_path] = data.signedUrl; setUrl(data.signedUrl) } }) }, [m.media_path])
  if (!m.media_path) return null
  if (!url) return <div style={{ color: '#667781', fontSize: 12 }}>carregando arquivo…</div>
  const t = m.media_type
  if (t === 'sticker') return <img src={url} alt="figurinha" style={{ width: 150, height: 150, objectFit: 'contain', display: 'block' }} />
  if (t === 'image') return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" style={{ width: '100%', maxWidth: 330, maxHeight: 340, objectFit: 'cover', borderRadius: 6, display: 'block' }} /></a>
  if (t === 'audio') return <audio controls preload="metadata" src={url} style={{ width: 280, maxWidth: '100%', height: 40 }} />
  if (t === 'video') return <video controls preload="metadata" src={url} style={{ width: '100%', maxWidth: 330, maxHeight: 340, borderRadius: 6, display: 'block', background: '#000' }} />
  return <a href={url} target="_blank" rel="noreferrer" className="doc-att"><span className="doc-ic">{(m.media_name || '').split('.').pop()?.slice(0, 4).toUpperCase() || 'DOC'}</span><span style={{ flex: 1, minWidth: 0 }}><b>{m.media_name || 'Documento'}</b><small>{(m.media_mime || '').split('/')[1] || 'arquivo'}</small></span><span style={{ fontSize: 18 }}>⤓</span></a>
}
const tipoDe = (mime: string) => mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'document'
const REC = typeof MediaRecorder !== 'undefined' ? ['audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) : undefined

const STG: Record<string, [string, string]> = { novo: ['Novo', 't-n'], qualificado: ['Qualificado', 't-bl'], consulta: ['Consulta', 't-w'], proposta: ['Proposta', 't-g'], fechado: ['Contrato', 't-ok'], perdido: ['Perdido', 't-b'] }
const ORIG: Record<string, string> = { meta: 'Meta Ads', google: 'Google Ads', site: 'Site', indicacao: 'Indicação', organico: 'Orgânico', outro: 'Não identificado' }
const CORES = ['#0f6e8c', '#7c3aed', '#b45309', '#be123c', '#15803d', '#1d4ed8', '#57534e', '#7a5a20']
const cor = (s = '') => CORES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % CORES.length]
const hora = (v: string) => { if (!v) return ''; const d = new Date(v), h = new Date(); if (d.toDateString() === h.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); const o = new Date(h.getTime() - 864e5); if (d.toDateString() === o.toDateString()) return 'Ontem'; return (h.getTime() - d.getTime()) < 6 * 864e5 ? d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') : d.toLocaleDateString('pt-BR') }
const dia = (v: string) => { const d = new Date(v), h = new Date(); if (d.toDateString() === h.toDateString()) return 'HOJE'; if (d.toDateString() === new Date(h.getTime() - 864e5).toDateString()) return 'ONTEM'; return d.toLocaleDateString('pt-BR') }
const fone = (p = '') => { const d = p.replace(/\D/g, ''); return d.length >= 12 ? `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, -4)}-${d.slice(-4)}` : p }
const RAPIDAS_PADRAO = [['boas-vindas', 'Olá! Aqui é da MC Advogados. Como podemos te ajudar?'], ['horario', 'Nosso atendimento é de segunda a sexta, das 9h às 18h.'], ['documentos', 'Para analisarmos seu caso, pode nos enviar uma foto dos documentos por aqui?'], ['consulta', 'Podemos agendar uma consulta por videochamada com um dos nossos advogados. Qual o melhor dia e horário para você?']]

function Ring({ v }: { v: number }) {
  const c = v >= 70 ? '#16a34a' : v >= 40 ? '#d97706' : '#dc2626', r = 26, L = 2 * Math.PI * r
  return <svg width="64" height="64" viewBox="0 0 64 64" style={{ flex: 'none' }}><circle cx="32" cy="32" r={r} fill="none" stroke="#eee8dc" strokeWidth="6" />
    <circle cx="32" cy="32" r={r} fill="none" stroke={c} strokeWidth="6" strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - v / 100)} transform="rotate(-90 32 32)" />
    <text x="32" y="38" textAnchor="middle" fontSize="18" fontWeight="800" fill="#1A1916">{v}</text></svg>
}

export default function Atendimento({ me }: { me: { id: string; name: string } }) {
  const [convs, setConvs] = useState<any[] | null>(null); const [sel, setSel] = useState<any>(null); const [msgs, setMsgs] = useState<any[]>([])
  const [txt, setTxt] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [nova, setNova] = useState(false)
  const [painel, setPainel] = useState(() => { try { return localStorage.getItem('mc_painel') !== '0' } catch { return true } })
  const togglePainel = () => setPainel(v => { try { localStorage.setItem('mc_painel', v ? '0' : '1') } catch { } return !v })
  const [menu, setMenu] = useState<any>(null); const [resp, setResp] = useState<any>(null); const [enc, setEnc] = useState<any>(null); const [info, setInfo] = useState<any>(null)
  useEffect(() => { const f = () => setMenu(null); addEventListener('click', f); addEventListener('scroll', f, true); return () => { removeEventListener('click', f); removeEventListener('scroll', f, true) } }, [])
  const abrirMenu = (e: React.MouseEvent, tipo: string, item: any) => { e.preventDefault(); e.stopPropagation(); setMenu({ x: Math.min(e.clientX, innerWidth - 240), y: Math.min(e.clientY, innerHeight - 320), tipo, item }) }
  const [filtro, setFiltro] = useState('tudo'); const [q, setQ] = useState(''); const [equipe, setEquipe] = useState<any[]>([]); const [rapidas, setRapidas] = useState<string[][]>(RAPIDAS_PADRAO)
  const end = useRef<HTMLDivElement>(null); const [ai, setAi] = useState<any>(null); const [aiBusy, setAiBusy] = useState(false); const inp = useRef<HTMLInputElement>(null)
  const loadC = () => sb.from('conversations').select('*,leads(id,name,stage,score,ai_summary,ai_next,ai_intent,origin,area,value,campaign_name,ad_name,client_id),profiles(name)').order('last_message_at', { ascending: false }).limit(300).then(({ data }) => { setConvs(data || []); setSel((s: any) => s ? (data || []).find((c: any) => c.id === s.id) || s : s) })
  const loadM = (id: string) => sb.from('messages').select('*,profiles(name)').eq('conversation_id', id).order('created_at').limit(500).then(({ data }) => setMsgs(data || []))
  const selRef = useRef<string | null>(null)
  useEffect(() => {
    loadC()
    sb.from('profiles').select('id,name').eq('active', true).neq('role', 'agencia').then(({ data }) => setEquipe(data || []))
    sb.from('settings').select('value').eq('key', 'respostas_rapidas').maybeSingle().then(({ data }) => { if (Array.isArray(data?.value?.lista) && data!.value.lista.length) setRapidas(data!.value.lista) })
    const ch = sb.channel('wa').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p: any) => { loadC(); if (p.new?.conversation_id === selRef.current) loadM(selRef.current!) }).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [])
  useEffect(() => {
    setAi(sel?.ai_suggestion || sel?.leads?.ai_summary ? { sugestao: sel.ai_suggestion, resumo: sel.leads?.ai_summary, proximo_passo: sel.leads?.ai_next, score: sel.leads?.score, intencao: sel.leads?.ai_intent } : null)
    selRef.current = sel?.id || null; setErr('')
    if (sel) { loadM(sel.id); if (sel.unread) sb.from('conversations').update({ unread: 0 }).eq('id', sel.id).then(loadC) }
  }, [sel?.id])
  useEffect(() => { end.current?.scrollIntoView() }, [msgs.length, sel?.id])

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
      await callFn('whatsapp', { conversation_id: sel.id, body: txt.trim(), ...extra, ...(resp && !file ? { reply_to: resp.id } : {}) })
      setResp(null)
      if (!sel.assigned_to) await sb.from('conversations').update({ assigned_to: me.id }).eq('id', sel.id)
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
  async function analisar() { setAiBusy(true); setErr(''); try { setAi(await callFn('analise', { conversation_id: sel.id })); loadC() } catch (e: any) { setErr(e.message) } setAiBusy(false) }
  const upConv = async (c: any, v: any) => { await sb.from('conversations').update(v).eq('id', c.id); loadC() }
  const upMsg = async (m: any, v: any) => { await sb.from('messages').update(v).eq('id', m.id); if (sel) loadM(sel.id) }
  const baixar = async (m: any) => { const { data } = await sb.storage.from('whatsapp').createSignedUrl(m.media_path, 300, { download: m.media_name || true }); if (data) location.href = data.signedUrl }
  const upLead = async (v: any) => { if (!sel?.leads?.id) return; const { error } = await sb.from('leads').update(v).eq('id', sel.leads.id); if (error) setErr(error.message); loadC() }

  const lista = (convs || []).filter(c => filtro === 'arq' ? c.archived : !c.archived).filter(c => filtro === 'naolidas' ? c.unread > 0 || c.marked_unread : filtro === 'minhas' ? c.assigned_to === me.id : filtro === 'sem' ? !c.assigned_to : true)
    .filter(c => !q || [c.name, c.phone, c.leads?.name].some(v => String(v || '').toLowerCase().includes(q.toLowerCase()))).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
  const naoLidas = (convs || []).reduce((a, c) => a + (c.unread ? 1 : 0), 0)
  const L = sel?.leads; const st = STG[L?.stage] || STG.novo
  const sugRapidas = txt.startsWith('/') ? rapidas.filter(([k]) => k.startsWith(txt.slice(1).toLowerCase())) : []
  let ultimoDia = ''

  return <>
    <div className={'wa3' + (sel ? ' chat' : '') + (painel ? '' : ' sem-painel')}>
      <div className="wl">
        <div className="wl-h"><div className="av" style={{ background: cor(me.name) }}>{initials(me.name)}</div><span className="sp" />
          <button className="ico" title="Nova conversa" onClick={() => setNova(true)}>＋</button></div>
        <div className="wl-s"><input placeholder="Pesquisar ou começar uma nova conversa" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="wl-f">{[['tudo', 'Tudo'], ['naolidas', `Não lidas${naoLidas ? ` (${naoLidas})` : ''}`], ['minhas', 'Minhas'], ['sem', 'Sem atendente'], ['arq', 'Arquivadas']].map(([k, n]) =>
          <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{n}</button>)}</div>
        <div className="wl-l">{!convs ? <div className="empty">Carregando…</div> : !lista.length ? <div className="empty">Nenhuma conversa.</div> :
          lista.map(c => { const s = STG[c.leads?.stage]; const nm = c.name || c.leads?.name || fone(c.phone)
            return <div key={c.id} className={'wc' + (sel?.id === c.id ? ' on' : '')} onClick={() => { setSel(c); if (c.marked_unread) upConv(c, { marked_unread: false }) }} onContextMenu={e => abrirMenu(e, 'conv', c)}>
              <div className="av" style={{ width: 46, height: 46, background: cor(nm), fontSize: 15 }}>{initials(nm)}</div>
              <div className="x"><div className="l1"><b>{nm}</b><small className={c.unread || c.marked_unread ? 'nw' : ''}>{hora(c.last_message_at)}</small></div>
                <div className="l2"><span>{c.last_direction === 'out' ? '✓✓ ' : ''}{c.ai_paused ? '' : '✦ IA · '}{c.leads?.area || fone(c.phone)}</span><span style={{ display: 'flex', gap: 4, alignItems: 'center', flex: 'none' }}>{c.pinned && <span title="Fixada" style={{ fontSize: 12 }}>📌</span>}{c.unread ? <i className="bd">{c.unread}</i> : c.marked_unread ? <i className="bd" style={{ minWidth: 12, height: 12, padding: 0 }} /> : null}</span></div>
                <div className="l3">{s && <span className={'tag ' + s[1]}>{s[0]}</span>}<small>· {c.profiles?.name || 'Sem atendente'}</small></div></div></div> })}</div>
      </div>

      <div className="cv">{!sel ? <div className="empty" style={{ margin: 'auto' }}>Selecione uma conversa</div> : <>
        <div className="cvh"><button className="menu-btn" onClick={() => setSel(null)}>‹</button>
          <div className="av" style={{ background: cor(sel.name || sel.phone) }}>{initials(sel.name || sel.phone)}</div>
          <div style={{ minWidth: 0 }}><b>{sel.name || L?.name || fone(sel.phone)}</b><small style={{ display: 'block', color: '#667781' }}>{fone(sel.phone)}</small></div><span className="sp" />
          <span className="tag t-g" style={{ padding: '6px 12px' }}>Atendente: {sel.profiles?.name || (sel.ai_paused ? '—' : 'IA')}</span>
          <button className={'btn sm ' + (sel.ai_paused ? 'g' : 'o')} title={sel.ai_pause_reason || ''} onClick={async () => { const v = !sel.ai_paused; await sb.from('conversations').update({ ai_paused: v, ai_pause_reason: v ? 'pausada manualmente' : null }).eq('id', sel.id); loadC() }}>{sel.ai_paused ? '▶ Reativar IA' : '⏸ Pausar IA'}</button>
          <button className={'btn sm ' + (painel ? '' : 'o')} title={painel ? 'Esconder dados do caso' : 'Mostrar dados do caso'} onClick={togglePainel}>{painel ? 'Ocultar painel ›' : '‹ Dados do caso'}</button></div>
        <div className="msgs">
          {L?.ad_name || L?.campaign_name ? <div className="sys">⚙ Contato iniciado pelo anúncio “{L.ad_name || L.campaign_name}”</div> : L?.origin && L.origin !== 'outro' ? <div className="sys">⚙ Origem: {ORIG[L.origin]}</div> : null}
          {msgs.filter(m => !m.hidden).map(m => { const d = dia(m.created_at); const sep = d !== ultimoDia; ultimoDia = d
            const q = m.reply_to ? msgs.find(x => x.id === m.reply_to) : null
            const cls = m.media_type === 'sticker' && !m.body ? ' sticker' : (m.media_type === 'image' || m.media_type === 'video') ? ' media' : ''
            return <Fragment key={m.id}>{sep && <div className="day">{d}</div>}
              <div id={'m-' + m.id} className={'m ' + m.direction + cls} onContextMenu={e => abrirMenu(e, 'msg', m)}>
                <button className="m-arrow" aria-label="Opções da mensagem" onClick={e => abrirMenu(e, 'msg', m)}>⌄</button>
                {m.direction === 'out' && cls !== ' sticker' && <b className="who">{m.by_ai ? '✦ IA' : m.profiles?.name || 'Equipe'}</b>}
                {q && <div className="quote" onClick={() => document.getElementById('m-' + q.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><b>{q.direction === 'in' ? (sel.name || 'Contato') : 'Você'}</b><span>{q.body || (q.media_type ? '📎 ' + ({ image: 'Foto', audio: 'Áudio', video: 'Vídeo', sticker: 'Figurinha', document: q.media_name || 'Documento' } as any)[q.media_type] : '')}</span></div>}
                <Midia m={m} />{m.body && <span className="txt">{m.body}</span>}
                {m.transcript && <i style={{ display: 'block', fontSize: 12.5, color: '#54656f', marginTop: 4 }}>“{m.transcript}”</i>}
                <small className="meta">{m.starred && '★ '}{new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}{m.direction === 'out' && <span style={{ color: m.status === 'read' ? '#53bdeb' : '#8696a0' }}> {m.status === 'enviada' || m.status === 'sent' ? '✓' : '✓✓'}</span>}</small></div></Fragment> })}
          <div ref={end} /></div>
        {err && <div className="err" style={{ margin: '0 14px 8px' }}>{err}</div>}
        {ai?.sugestao && <div className="sug"><span style={{ color: 'var(--gd)', fontSize: 18 }}>✦</span><div style={{ flex: 1 }}><b>Sugestão da IA</b><p>“{ai.sugestao}”</p>
          <div className="row" style={{ gap: 8, marginTop: 6 }}><button className="chip g" onClick={() => setTxt(ai.sugestao)}>Usar resposta</button><button className="chip" onClick={() => { setTxt(ai.sugestao); setTimeout(() => inp.current?.focus(), 0) }}>Editar</button></div></div></div>}
        {resp && <div className="reply-bar"><div className="quote" style={{ flex: 1, margin: 0 }}><b>{resp.direction === 'in' ? (sel.name || 'Contato') : 'Você'}</b><span>{resp.body || '📎 mídia'}</span></div><button className="ico" onClick={() => setResp(null)} aria-label="Cancelar resposta">✕</button></div>}
        <div className="qr">{(sugRapidas.length ? sugRapidas : rapidas).slice(0, 6).map(([k, t]) => <button key={k} className="chip" title={t} onClick={() => setTxt(t)}>/{k}</button>)}</div>
        <div className="cmp">
          <label className="ico" title="Anexar foto, vídeo, áudio ou documento">📎<input type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) send(f, f.name); e.target.value = '' }} /></label>
          <input ref={inp} className="inp" placeholder={sel.ai_paused ? 'Digite uma mensagem' : 'Digite uma mensagem (ao responder, a IA pausa nesta conversa)'} value={txt} onChange={e => setTxt(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setResp(null); if (e.key === 'Enter') { if (sugRapidas.length === 1 && txt.startsWith('/')) { e.preventDefault(); setTxt(sugRapidas[0][1]) } else send() } }} />
          {!txt.trim() && REC ? <button className={'ico ' + (rec ? 'rec' : '')} disabled={busy} onClick={gravar} title="Gravar áudio">{rec ? '■' : '🎤'}</button>
            : <button className="btn g" disabled={busy || !txt.trim()} onClick={() => send()}>{busy ? '…' : 'Enviar'}</button>}</div></>}</div>

      {sel && painel && <aside className="lp">
        <div className="lp-top"><div className="av" style={{ width: 84, height: 84, fontSize: 28, background: cor(sel.name || sel.phone) }}>{initials(sel.name || L?.name || sel.phone)}</div>
          <h3>{sel.name || L?.name || fone(sel.phone)}</h3><small>{fone(sel.phone)}</small>
          <div className="row" style={{ justifyContent: 'center', gap: 6, marginTop: 10 }}><span className={'tag ' + st[1]}>{st[0]}</span>{L?.area && <span className="tag t-g">{L.area}</span>}{L?.origin && <span className={'tag ' + (L.origin === 'meta' ? 't-meta' : L.origin === 'google' ? 't-goo' : 't-n')}>{ORIG[L.origin]}</span>}</div></div>
        <div className="lp-s"><h6>DADOS DO CASO</h6>
          <div className="kv"><span>Etapa</span><select value={L?.stage || 'novo'} onChange={e => upLead({ stage: e.target.value })}>{Object.entries(STG).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></div>
          <div className="kv"><span>Área</span><input defaultValue={L?.area || ''} key={'a' + sel.id} placeholder="—" onBlur={e => e.target.value !== (L?.area || '') && upLead({ area: e.target.value || null })} /></div>
          <div className="kv"><span>Valor estimado</span><input defaultValue={L?.value ?? ''} key={'v' + sel.id} placeholder="R$ —" inputMode="decimal" onBlur={e => { const v = e.target.value ? Number(e.target.value.replace(/\./g, '').replace(',', '.')) : null; if (v !== L?.value) upLead({ value: v }) }} /></div>
          <div className="kv"><span>Atendente</span><select value={sel.assigned_to || ''} onChange={async e => { await sb.from('conversations').update({ assigned_to: e.target.value || null }).eq('id', sel.id); loadC() }}><option value="">Sem atendente</option>{equipe.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          {L?.campaign_name && <div className="kv"><span>Campanha</span><b>{L.campaign_name}</b></div>}</div>
        <div className="lp-s ia"><h6>✦ ANÁLISE DA IA</h6>
          {ai?.score != null || ai?.resumo ? <>
            <div className="row" style={{ flexWrap: 'nowrap', gap: 12 }}>{ai.score != null && <Ring v={Number(ai.score)} />}<div><b>{Number(ai.score) >= 70 ? 'Boa chance de fechar' : Number(ai.score) >= 40 ? 'Chance média' : 'Chance baixa'}</b><p style={{ fontSize: 13, color: 'var(--mut)' }}>{ai.intencao || ''}</p></div></div>
            {ai.resumo && <p><b>Resumo:</b> {ai.resumo}</p>}{ai.proximo_passo && <p><b>Próximo passo:</b> {ai.proximo_passo}</p>}</> : <p style={{ color: 'var(--mut)', fontSize: 13 }}>Ainda sem análise desta conversa.</p>}
          <button className="btn o sm" style={{ marginTop: 10 }} disabled={aiBusy} onClick={analisar}>{aiBusy ? 'Analisando…' : ai ? 'Analisar de novo' : 'Analisar com IA'}</button></div>
        <div className="lp-s"><h6>AÇÕES</h6>
          <div className="grid-2"><a className="btn o" href="#reun">📅 Reunião</a><a className="btn o" href="#agenda">⏰ Lembrete</a></div>
          <button className="btn g" style={{ width: '100%', marginTop: 10, height: 44 }} onClick={() => { const v = prompt('Valor do contrato (R$):', L?.value ? String(L.value) : ''); if (v === null) return; const n = Number(v.replace(/\./g, '').replace(',', '.')); upLead({ stage: 'fechado', ...(n ? { value: n } : {}) }) }}>Registrar contrato</button></div>
      </aside>}
    </div>
    {menu && <div className="ctx" style={{ left: menu.x, top: menu.y }} onClick={e => e.stopPropagation()}>
      {menu.tipo === 'msg' ? (() => { const m = menu.item; const it: [string, () => void][] = [
        ['↩ Responder', () => { setResp(m); setTimeout(() => inp.current?.focus(), 0) }],
        ...(m.body || m.transcript ? [['⧉ Copiar', () => navigator.clipboard.writeText(m.body || m.transcript)] as [string, () => void]] : []),
        ...(m.media_path ? [['⤓ Baixar', () => baixar(m)] as [string, () => void]] : []),
        ['➦ Encaminhar', () => setEnc(m)],
        [m.starred ? '☆ Desfavoritar' : '★ Favoritar', () => upMsg(m, { starred: !m.starred })],
        ['✦ Responder com IA', () => { analisar() }],
        ['ⓘ Dados da mensagem', () => setInfo(m)],
        ['🗑 Ocultar do sistema', () => { if (confirm('Ocultar esta mensagem só no sistema? (o cliente continua vendo no WhatsApp)')) upMsg(m, { hidden: true }) }]]
        return it.map(([n, f]) => <button key={n} onClick={() => { setMenu(null); f() }}>{n}</button>) })()
      : (() => { const c = menu.item; const it: [string, () => void][] = [
        [c.pinned ? '📌 Desafixar conversa' : '📌 Fixar conversa', () => upConv(c, { pinned: !c.pinned })],
        [c.unread || c.marked_unread ? '✓ Marcar como lida' : '● Marcar como não lida', () => upConv(c, c.unread || c.marked_unread ? { unread: 0, marked_unread: false } : { marked_unread: true })],
        ['👤 Atribuir a mim', () => upConv(c, { assigned_to: me.id })],
        [c.ai_paused ? '▶ Reativar IA' : '⏸ Pausar IA', () => upConv(c, { ai_paused: !c.ai_paused, ai_pause_reason: c.ai_paused ? null : 'pausada manualmente' })],
        [c.archived ? '⇪ Desarquivar' : '🗄 Arquivar conversa', () => upConv(c, { archived: !c.archived })],
        ['⧉ Copiar número', () => navigator.clipboard.writeText(c.phone)]]
        return it.map(([n, f]) => <button key={n} onClick={() => { setMenu(null); f() }}>{n}</button>) })()}
    </div>}
    {enc && <Modal title="Encaminhar mensagem" onClose={() => setEnc(null)}>
      <p style={{ fontSize: 13, color: 'var(--mut)', marginBottom: 10 }}>“{(enc.body || enc.transcript || (enc.media_name || 'arquivo')).slice(0, 140)}”</p>
      <div style={{ maxHeight: 360, overflow: 'auto' }}>{(convs || []).filter(c => c.id !== sel?.id).map(c => <button key={c.id} className="row" style={{ width: '100%', border: 0, background: 'none', padding: '8px 4px', borderBottom: '1px solid #f0ece3', textAlign: 'left' }} onClick={async () => {
        try {
          if (enc.media_path) {
            const { data: f } = await sb.storage.from('whatsapp').download(enc.media_path); if (!f) throw new Error('Arquivo não encontrado.')
            const path = `out/${c.id}/${crypto.randomUUID()}-${(enc.media_name || 'arquivo').replace(/[^\w.\-]+/g, '_')}`
            await sb.storage.from('whatsapp').upload(path, f, { contentType: f.type })
            await callFn('whatsapp', { conversation_id: c.id, body: enc.body || '', media_path: path, media_type: enc.media_type, media_name: enc.media_name || 'arquivo' })
          } else await callFn('whatsapp', { conversation_id: c.id, body: enc.body || enc.transcript })
          setEnc(null); loadC(); alert('Encaminhada para ' + (c.name || c.phone))
        } catch (e: any) { alert(e.message) }
      }}><div className="av" style={{ background: cor(c.name || c.phone) }}>{initials(c.name || c.phone)}</div><b>{c.name || fone(c.phone)}</b></button>)}</div>
    </Modal>}
    {info && <Modal title="Dados da mensagem" onClose={() => setInfo(null)}>
      <div className="kv"><span>Enviada em</span><b>{new Date(info.created_at).toLocaleString('pt-BR')}</b></div>
      <div className="kv"><span>Direção</span><b>{info.direction === 'in' ? 'Recebida do cliente' : 'Enviada pelo escritório'}</b></div>
      {info.direction === 'out' && <div className="kv"><span>Enviada por</span><b>{info.by_ai ? 'IA de atendimento' : info.profiles?.name || 'Celular / equipe'}</b></div>}
      <div className="kv"><span>Situação</span><b>{({ read: 'Lida', delivered: 'Entregue', sent: 'Enviada', enviada: 'Enviada', recebida: 'Recebida' } as any)[info.status] || info.status}</b></div>
      {info.media_type && <div className="kv"><span>Tipo</span><b>{info.media_type}</b></div>}
    </Modal>}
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
