import { useState } from 'react'
import { sb } from '../supabase'
export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in'); const [name, setName] = useState('')
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  async function go(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setBusy(true)
    const r = mode === 'in' ? await sb.auth.signInWithPassword({ email, password: pw })
      : await sb.auth.signUp({ email, password: pw, options: { data: { name } } })
    setBusy(false)
    if (r.error) setMsg(r.error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : r.error.message)
    else if (mode === 'up' && !r.data.session) setMsg('Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.')
  }
  return <div className="login">
    <div className="l"><img src="/img/mc.png" alt="MC Advogados" /><h1>Sistema de gestão do escritório</h1>
      <p>Atendimento, funil de clientes, processos, contratos, financeiro e assistente jurídico com IA em um só lugar.</p></div>
    <div className="r"><form onSubmit={go}>
      <h2 className="serif" style={{ fontSize: 30, fontWeight: 600 }}>{mode === 'in' ? 'Entrar' : 'Criar conta'}</h2>
      {mode === 'up' && <input className="inp" placeholder="Seu nome" value={name} onChange={e => setName(e.target.value)} required />}
      <input className="inp" type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
      <input className="inp" type="password" placeholder="Senha (mín. 8 caracteres)" minLength={mode === 'up' ? 8 : undefined} value={pw} onChange={e => setPw(e.target.value)} required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
      {msg && <div className={msg.startsWith('Conta criada') ? 'note' : 'err'}>{msg}</div>}
      <button className="btn g" disabled={busy}>{busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : 'Criar conta'}</button>
      <button type="button" className="btn o" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>{mode === 'in' ? 'Criar conta da equipe' : 'Já tenho conta'}</button>
      <small style={{ color: 'var(--mut)' }}>O primeiro cadastro vira administrador. Os demais precisam ser liberados por ele.</small>
    </form></div></div>
}
