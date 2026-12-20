import { useEffect, useState, lazy, Suspense } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from './supabase'
import { initials } from './util'
import Login, { NovaSenha } from './pages/Login'
import { can } from './supabase'
import Sino from './Sino'
import SalaCliente from './pages/SalaCliente'
const Agencia = lazy(() => import('./agencia/Agencia'))

const P = {
  dash: lazy(() => import('./pages/Dashboard')), chat: lazy(() => import('./pages/Atendimento')), funil: lazy(() => import('./pages/Funil')),
  conv: lazy(() => import('./pages/Conversoes')), ia_an: lazy(() => import('./pages/Analises')), ia: lazy(() => import('./pages/Assistente')), clientes: lazy(() => import('./pages/Cadastros').then(m => ({ default: m.Clientes }))),
  processos: lazy(() => import('./pages/Cadastros').then(m => ({ default: m.Processos }))), agenda: lazy(() => import('./pages/Cadastros').then(m => ({ default: m.Agenda }))), reun: lazy(() => import('./pages/Reunioes')),
  contratos: lazy(() => import('./pages/Cadastros').then(m => ({ default: m.Contratos }))), fin: lazy(() => import('./pages/Financeiro')),
  nf: lazy(() => import('./pages/Notas')), rel: lazy(() => import('./pages/Relatorios')), cfg: lazy(() => import('./pages/Config')),
}
type K = keyof typeof P
const MENU: ([string] | [K, string])[] = [['Principal'], ['dash', 'Dashboard'], ['chat', 'Atendimento'], ['funil', 'Funil de leads'], ['ia_an', 'IA · Análises'], ['conv', 'Conversões Ads'],
  ['Escritório'], ['ia', 'Assistente jurídico IA'], ['clientes', 'Clientes'], ['processos', 'Processos'], ['agenda', 'Agenda e prazos'], ['reun', 'Reuniões'], ['contratos', 'Contratos'],
  ['Gestão'], ['fin', 'Financeiro'], ['nf', 'Notas fiscais'], ['rel', 'Relatórios'], ['cfg', 'Configurações']]

export type Profile = { id: string; name: string; email: string; role: string; active: boolean }

export default function App() {
  if (location.pathname.startsWith('/sala/')) return <SalaCliente room={location.pathname.split('/')[2] || ''} />
  if (location.pathname.startsWith('/agencia')) return <Suspense fallback={null}><Agencia /></Suspense>
  return <Sistema />
}
function Sistema() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [me, setMe] = useState<Profile | null | undefined>(undefined)
  const [page, setPage] = useState<K>(() => (location.hash.slice(1) as K) in P ? location.hash.slice(1) as K : 'dash')
  const [open, setOpen] = useState(false); const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((e, s) => { setSession(s); if (e === 'PASSWORD_RECOVERY') setRecovery(true) }); return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) { setMe(session === null ? null : undefined); return }
    sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(({ data }) => setMe(data as Profile))
  }, [session?.user.id])
  useEffect(() => { const h = () => { const k = location.hash.slice(1) as K; if (k in P) setPage(k) }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, [])

  if (session === undefined || (session && me === undefined)) return <div className="empty">Carregando…</div>
  if (!session) return <Login />
  if (me?.role === 'agencia') { location.replace('/agencia'); return null }
  if (recovery) return <NovaSenha done={() => setRecovery(false)} />
  if (!me || !me.active) return <div className="login"><div className="l"><img src="/img/mc.png" alt="" /><h1>Acesso aguardando liberação</h1>
    <p>Sua conta foi criada. Peça ao administrador do escritório para liberar o acesso em Configurações → Equipe.</p>
    <button className="btn o" style={{ marginTop: 24, width: 160 }} onClick={() => sb.auth.signOut()}>Sair</button></div><div className="r" /></div>

  const menu = MENU.filter((m, i) => m.length === 2 ? can(me.role, m[0]) : MENU.slice(i + 1).find(x => x.length === 1 || can(me.role, (x as any)[0]))?.length === 2)
  const pg: K = can(me.role, page) ? page : 'dash'
  const Page = P[pg]; const title = (MENU.find(m => m[0] === pg) as any)?.[1]
  return <div className="app">
    <aside className={'sb' + (open ? ' open' : '')}>
      <div className="ws"><img src="/img/mc.png" alt="" /><div><b>MC Advogados</b><small>Sistema de gestão</small></div></div>
      {menu.map((m, i) => m.length === 1 ? <h6 key={i}>{m[0].toUpperCase()}</h6> :
        <a key={m[0]} href={'#' + m[0]} className={pg === m[0] ? 'on' : ''} onClick={() => setOpen(false)}>{m[1]}</a>)}
      <div className="me"><div className="av">{initials(me.name)}</div><div><b>{me.name}</b><small>{me.role}</small></div><button onClick={() => sb.auth.signOut()}>Sair</button></div>
    </aside>
    <div className="main">
      <div className="top"><button className="menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button><h1>{title}</h1><span className="sp" /><Sino me={me} /></div>
      <div className="ct" onClick={() => open && setOpen(false)}><Suspense fallback={<div className="empty">Carregando…</div>}><Page me={me} /></Suspense></div>
    </div>
  </div>
}
