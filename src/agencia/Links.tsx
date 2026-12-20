import { useEffect, useState } from 'react'
import { sb, FN_URL } from '../supabase'
import { Crud, Field } from '../ui'
const BASE = FN_URL + '/norttrack'
export default function Links() {
  const [clicks, setClicks] = useState<Record<string, [number, number]>>({}); const [links, setLinks] = useState<any[]>([])
  useEffect(() => { sb.from('track_clicks').select('link_id,lead_id').gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).limit(20000).then(({ data }) => { const m: any = {}; (data || []).forEach(c => { m[c.link_id] = m[c.link_id] || [0, 0]; m[c.link_id][0]++; if (c.lead_id) m[c.link_id][1]++ }); setClicks(m) }) }, [])
  const f: Field[] = [{ k: 'name', label: 'Nome (ex.: Site, Google Ads, Bio Instagram)', required: true, full: true }, { k: 'phone', label: 'WhatsApp de destino (com DDD)', required: true }, { k: 'message', label: 'Mensagem inicial' },
  { k: 'utm_source', label: 'utm_source padrão' }, { k: 'utm_medium', label: 'utm_medium padrão' }, { k: 'utm_campaign', label: 'utm_campaign padrão' }, { k: 'utm_content', label: 'utm_content padrão' }]
  const ex = links[0]
  return <>
    <div className="card" style={{ marginBottom: 14 }}><h3>Como funciona</h3>
      <p style={{ fontSize: 13.5, lineHeight: 1.6 }}>Cada clique no link (ou no botão de WhatsApp do site com o script) guarda GCLID, fbclid, cookies da Meta e UTMs, e abre o WhatsApp com um código como <b>#a1b2c3</b> no fim da mensagem. Quando a mensagem chega, o NortTrack liga o lead ao clique e à campanha. Anúncios de clique para WhatsApp da Meta são identificados automaticamente, sem link.</p></div>
    <Crud table="track_links" title="link" fields={f} defaults={{ message: 'Olá! Gostaria de mais informações.' }} onRows={setLinks}
      cols={[{ k: 'name', label: 'Link', render: r => <b>{r.name}</b> }, { k: 'url', label: 'Endereço', render: r => <code style={{ fontSize: 12 }}>{BASE}/l/{r.slug}</code> },
      { k: 'c', label: 'Cliques 30d', render: r => clicks[r.id]?.[0] || 0 }, { k: 'l', label: 'Viraram lead', render: r => clicks[r.id]?.[1] || 0 }, { k: 'active', label: '', render: r => r.active ? <span className="tag t-ok">ativo</span> : <span className="tag t-n">inativo</span> }]}
      extra={r => <button className="btn o sm" onClick={() => { navigator.clipboard.writeText(`${BASE}/l/${r.slug}`); alert('Link copiado') }}>Copiar link</button>} />
    {ex && <div className="card" style={{ marginTop: 14 }}><h3>Script para o site <small>cole antes do &lt;/body&gt;</small></h3>
      <div className="code">{`<script src="${BASE}/s.js" data-link="${ex.slug}" defer></script>`}</div>
      <p style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 8 }}>Todos os botões e links de WhatsApp do site passam a ser rastreados (usa o link "{ex.name}"). Para Google Ads, ative a marcação automática (GCLID) na conta. Em anúncios que levam direto ao WhatsApp, use o endereço do link com UTMs, ex.: <code>{BASE}/l/{ex.slug}?utm_source=google&amp;utm_campaign=nome</code></p></div>}
  </>
}
