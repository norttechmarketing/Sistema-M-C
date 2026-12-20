import { useEffect, useState } from 'react'
import { sb } from './supabase'
import { dth } from './util'
export default function Sino({ me }: { me: { id: string } }) {
  const [list, setList] = useState<any[]>([]); const [open, setOpen] = useState(false)
  const load = () => sb.from('notifications').select('*').or(`user_id.eq.${me.id},user_id.is.null`).order('created_at', { ascending: false }).limit(30).then(({ data }) => setList(data || []))
  useEffect(() => { sb.rpc('gerar_alertas').then(load); const t = setInterval(load, 60000); return () => clearInterval(t) }, [])
  const unread = list.filter(n => !n.read).length
  return <div style={{ position: 'relative' }}>
    <button className="btn o" style={{ width: 40, padding: 0, position: 'relative' }} aria-label="Alertas" onClick={() => setOpen(!open)}>🔔
      {unread > 0 && <span style={{ position: 'absolute', top: -5, right: -5, background: 'var(--bad)', color: '#fff', borderRadius: 99, fontSize: 10, minWidth: 17, height: 17, display: 'grid', placeItems: 'center' }}>{unread}</span>}</button>
    {open && <div className="card" style={{ position: 'absolute', right: 0, top: 46, width: 'min(360px,88vw)', maxHeight: 440, overflow: 'auto', zIndex: 30, boxShadow: '0 12px 40px rgba(0,0,0,.15)', padding: 12 }}>
      <div className="row" style={{ marginBottom: 6 }}><b>Alertas</b><span className="sp" />{unread > 0 && <button className="btn o sm" onClick={async () => { await sb.from('notifications').update({ read: true }).in('id', list.filter(n => !n.read).map(n => n.id)); load() }}>Marcar como lidos</button>}</div>
      {!list.length ? <div className="empty" style={{ padding: 16 }}>Sem alertas.</div> : list.map(n => <a key={n.id} href={n.link || '#'} onClick={() => { setOpen(false); if (!n.read) sb.from('notifications').update({ read: true }).eq('id', n.id).then(load) }}
        style={{ display: 'block', padding: '9px 8px', borderRadius: 10, background: n.read ? 'none' : '#fbf6ea', marginBottom: 4 }}>
        <b style={{ fontSize: 13 }}>{n.title}</b><br /><span style={{ fontSize: 12.5, color: 'var(--mut)' }}>{n.body}</span><br /><small style={{ color: 'var(--mut)' }}>{dth(n.created_at)}</small></a>)}
    </div>}
  </div>
}
