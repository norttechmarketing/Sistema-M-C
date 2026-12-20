import { useState } from 'react'
import { sb } from '../supabase'
export default function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in'); const [name, setName] = useState('')
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  async function go(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setBusy(true)
    if (mode === 'reset') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin })
      setBusy(false); setMsg(error ? error.message : 'Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha.'); return
    }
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
      <h2 className="serif" style={{ fontSize: 30, fontWeight: 600 }}>{mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Recuperar senha'}</h2>
      {mode === 'up' && <input className="inp" placeholder="Seu nome" value={name} onChange={e => setName(e.target.value)} required />}
      <input className="inp" type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
      {mode !== 'reset' && <input className="inp" type="password" placeholder="Senha (mín. 8 caracteres)" minLength={mode === 'up' ? 8 : undefined} value={pw} onChange={e => setPw(e.target.value)} required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />}
      {msg && <div className={msg.startsWith('Conta criada') || msg.startsWith('Se o e-mail') ? 'note' : 'err'}>{msg}</div>}
      <button className="btn g" disabled={busy}>{busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Enviar link'}</button>
      {mode === 'in' && <button type="button" className="btn o" onClick={() => { setMode('reset'); setMsg(null) }}>Esqueci minha senha</button>}
      <button type="button" className="btn o" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>{mode === 'in' ? 'Criar conta da equipe' : 'Voltar para o login'}</button>
      <small style={{ color: 'var(--mut)' }}>O primeiro cadastro vira administrador. Os demais precisam ser liberados por ele.</small>
    </form></div></div>
}

export function NovaSenha({ done }: { done: () => void }) {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  return <div className="login"><div className="l"><img src="/img/mc.png" alt="" /><h1>Criar nova senha</h1></div><div className="r"><form onSubmit={async e => {
    e.preventDefault(); if (pw.length < 8) return setMsg('Use pelo menos 8 caracteres.'); if (pw !== pw2) return setMsg('As senhas não conferem.')
    setBusy(true); const { error } = await sb.auth.updateUser({ password: pw }); setBusy(false); if (error) setMsg(error.message); else done()
  }}><h2 className="serif" style={{ fontSize: 30, fontWeight: 600 }}>Nova senha</h2>
    <input className="inp" type="password" placeholder="Nova senha" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" />
    <input className="inp" type="password" placeholder="Repita a nova senha" value={pw2} onChange={e => setPw2(e.target.value)} autoComplete="new-password" />
    {msg && <div className="err">{msg}</div>}<button className="btn g" disabled={busy}>Salvar senha</button></form></div></div>
}
