import { useEffect, useState, lazy, Suspense } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from '../supabase'
import { initials } from '../util'
import './nt.css'
const P = { geral: lazy(() => import('./Geral')), leads: lazy(() => import('./Leads')), links: lazy(() => import('./Links')), conv: lazy(() => import('./Conversoes')), cfg: lazy(() => import('./Config')) }
type K = keyof typeof P
const MENU: [K, string][] = [['geral', 'Visão geral'], ['leads', 'Leads rastreados'], ['links', 'Links e script do site'], ['conv', 'Conversões'], ['cfg', 'Integrações']]

function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  return <div className="nt nt-login"><form onSubmit={async e => { e.preventDefault(); setBusy(true); setErr(''); const r = await sb.auth.signInWithPassword({ email, password: pw }); setBusy(false); if (r.error) setErr('E-mail ou senha incorretos.') }}>
    <img src="/img/norttrack.webp" alt="NortTrack" style={{ width: '100%', marginBottom: 18 }} />
    <input className="inp" type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required />
    <input className="inp" type="password" placeholder="Senha" value={pw} onChange={e => setPw(e.target.value)} autoComplete="current-password" required />
    {err && <div className="err">{err}</div>}<button className="btn g" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    <small style={{ color: '#7c8aa5', textAlign: 'center' }}>Acesso exclusivo da agência</small></form></div>
}

export default function Agencia() {
  const [session, setSession] = useState<Session | null | undefined>(undefined); const [me, setMe] = useState<any>(undefined)
  const [page, setPage] = useState<K>(() => (location.hash.slice(1) as K) in P ? location.hash.slice(1) as K : 'geral'); const [open, setOpen] = useState(false)
  useEffect(() => { document.title = 'NortTrack'; sb.auth.getSession().then(({ data }) => setSession(data.session)); const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s)); return () => data.subscription.unsubscribe() }, [])
  useEffect(() => { if (session) sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(({ data }) => setMe(data)); else if (session === null) setMe(null) }, [session?.user.id])
  useEffect(() => { const h = () => { const k = location.hash.slice(1) as K; if (k in P) setPage(k) }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, [])
  if (session === undefined || (session && me === undefined)) return <div className="nt nt-login"><p>Carregando…</p></div>
  if (!session) return <Login />
  if (!me || me.role !== 'agencia' || !me.active) return <div className="nt nt-login"><div style={{ textAlign: 'center' }}><img src="/img/norttrack.webp" alt="" style={{ width: 320 }} /><p style={{ margin: '18px 0' }}>Esta área é exclusiva da agência.</p><button className="btn o" onClick={() => sb.auth.signOut()}>Sair</button></div></div>
  const Page = P[page]
  return <div className="nt app">
    <aside className={'sb' + (open ? ' open' : '')}>
      <div style={{ padding: '6px 8px 14px' }}><img src="/img/norttrack.webp" alt="NortTrack" style={{ width: '100%' }} /></div>
      <div className="ws"><img src="/img/mc.png" alt="" /><div><b>MC Advogados</b><small>cliente</small></div></div>
      <h6>RASTREAMENTO</h6>
      {MENU.map(([k, n]) => <a key={k} href={'#' + k} className={page === k ? 'on' : ''} onClick={() => setOpen(false)}>{n}</a>)}
      <div className="me"><div className="av">{initials(me.name)}</div><div><b>{me.name}</b><small>agência</small></div><button onClick={() => sb.auth.signOut()}>Sair</button></div>
    </aside>
    <div className="main"><div className="top"><button className="menu-btn" onClick={() => setOpen(!open)}>☰</button><h1>{MENU.find(m => m[0] === page)?.[1]}</h1></div>
      <div className="ct" onClick={() => open && setOpen(false)}><Suspense fallback={<div className="empty">Carregando…</div>}><Page /></Suspense></div></div>
  </div>
}
