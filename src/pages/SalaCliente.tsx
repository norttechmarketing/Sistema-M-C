import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import Chamada from '../Chamada'
export default function SalaCliente({ room }: { room: string }) {
  const [info, setInfo] = useState<any>(undefined); const [in_, setIn] = useState(false); const [saiu, setSaiu] = useState(false)
  useEffect(() => { sb.rpc('sala_info', { p_room: room }).then(({ data }) => setInfo(data || null)) }, [])
  const wrap = (c: any) => <div style={{ minHeight: '100dvh', background: '#0b0b0c', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 16, gap: 16 }}><img src="/img/mc.png" alt="MC Advogados" style={{ width: 70 }} />{c}</div>
  if (info === undefined) return wrap(<p>Carregando…</p>)
  if (!info) return wrap(<p>Esta reunião não está disponível ou já foi encerrada.</p>)
  if (saiu) return wrap(<p>Você saiu da reunião. Obrigado!</p>)
  if (!in_) return wrap(<><h1 className="serif" style={{ fontSize: 30, textAlign: 'center' }}>{info.title}</h1><p style={{ color: '#a8a294' }}>com {info.host || 'MC Advogados'}</p>
    <button className="btn g" style={{ height: 46, padding: '0 28px' }} onClick={() => setIn(true)}>Entrar na reunião</button>
    <small style={{ color: '#8d887d', maxWidth: 360, textAlign: 'center' }}>O navegador vai pedir acesso à câmera e ao microfone. A reunião pode ser gravada; você verá um aviso quando isso acontecer.</small></>)
  return <div style={{ height: '100dvh', background: '#0b0b0c', padding: 8 }}><Chamada room={room} isHost={false} onLeave={() => setSaiu(true)} /></div>
}
