import { useEffect, useRef, useState } from 'react'
import { sb } from './supabase'
// Videochamada 1:1 por WebRTC; a sinalização passa pelo canal em tempo real do Supabase.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] }
export type Streams = { local: MediaStream | null; remote: MediaStream | null }
export default function Chamada({ room, isHost, onStreams, onLeave, recording }: { room: string; isHost: boolean; onStreams?: (s: Streams) => void; onLeave: () => void; recording?: boolean }) {
  const lv = useRef<HTMLVideoElement>(null), rv = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState('Abrindo câmera…'); const [mic, setMic] = useState(true); const [cam, setCam] = useState(true); const [remoteRec, setRemoteRec] = useState(false)
  const local = useRef<MediaStream | null>(null), pc = useRef<RTCPeerConnection | null>(null), ch = useRef<any>(null), remote = useRef<MediaStream | null>(null)
  const send = (event: string, payload: any = {}) => ch.current?.send({ type: 'broadcast', event, payload })
  function novaConexao() {
    pc.current?.close()
    const p = new RTCPeerConnection(ICE); pc.current = p
    local.current?.getTracks().forEach(t => p.addTrack(t, local.current!))
    p.onicecandidate = e => e.candidate && send('ice', { c: e.candidate.toJSON() })
    p.ontrack = e => { remote.current = e.streams[0]; if (rv.current) rv.current.srcObject = e.streams[0]; setState(''); onStreams?.({ local: local.current, remote: remote.current }) }
    p.onconnectionstatechange = () => { if (['failed', 'disconnected'].includes(p.connectionState)) setState(isHost ? 'Conexão perdida. Aguardando o cliente voltar…' : 'Conexão perdida. Tentando de novo…'); if (p.connectionState === 'failed' && !isHost) send('hello') }
    return p
  }
  useEffect(() => {
    let dead = false
    ;(async () => {
      try { local.current = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }) }
      catch { setState('Não foi possível abrir câmera/microfone. Verifique a permissão do navegador.'); return }
      if (dead) return local.current.getTracks().forEach(t => t.stop())
      if (lv.current) lv.current.srcObject = local.current
      onStreams?.({ local: local.current, remote: null })
      setState(isHost ? 'Aguardando o cliente entrar…' : 'Aguardando o advogado…')
      const c = sb.channel('sala-' + room, { config: { broadcast: { self: false } } }); ch.current = c
      c.on('broadcast', { event: 'hello' }, async () => { if (!isHost) return; const p = novaConexao(); await p.setLocalDescription(await p.createOffer()); send('offer', { sdp: p.localDescription }) })
        .on('broadcast', { event: 'host' }, () => { if (!isHost) send('hello') })
        .on('broadcast', { event: 'offer' }, async ({ payload }: any) => { if (isHost) return; const p = novaConexao(); await p.setRemoteDescription(payload.sdp); await p.setLocalDescription(await p.createAnswer()); send('answer', { sdp: p.localDescription }) })
        .on('broadcast', { event: 'answer' }, async ({ payload }: any) => { if (isHost && pc.current) await pc.current.setRemoteDescription(payload.sdp) })
        .on('broadcast', { event: 'ice' }, async ({ payload }: any) => { try { await pc.current?.addIceCandidate(payload.c) } catch { } })
        .on('broadcast', { event: 'rec' }, ({ payload }: any) => setRemoteRec(!!payload.on))
        .on('broadcast', { event: 'bye' }, () => { setState(isHost ? 'O cliente saiu da sala.' : 'O advogado encerrou a reunião.'); if (rv.current) rv.current.srcObject = null })
        .subscribe(st => { if (st === 'SUBSCRIBED') send(isHost ? 'host' : 'hello') })
    })()
    return () => { dead = true; send('bye'); pc.current?.close(); local.current?.getTracks().forEach(t => t.stop()); if (ch.current) sb.removeChannel(ch.current) }
  }, [room])
  useEffect(() => { if (isHost) send('rec', { on: !!recording }) }, [recording])
  return <div style={{ position: 'relative', background: '#0b0b0c', borderRadius: 16, overflow: 'hidden', height: '100%', minHeight: 320 }}>
    <video ref={rv} autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#111' }} />
    <video ref={lv} autoPlay playsInline muted style={{ position: 'absolute', right: 14, top: 14, width: '24%', minWidth: 110, borderRadius: 10, border: '2px solid #333', transform: 'scaleX(-1)', background: '#222' }} />
    {state && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#d6d3cc', pointerEvents: 'none', padding: 20, textAlign: 'center' }}>{state}</div>}
    {(recording || remoteRec) && <div style={{ position: 'absolute', left: 14, top: 14, background: '#dc2626', color: '#fff', borderRadius: 99, padding: '4px 12px', fontSize: 12, fontWeight: 800 }}>● Gravando</div>}
    <div style={{ position: 'absolute', bottom: 14, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 10 }}>
      <button className="btn o" onClick={() => { const t = local.current?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; setMic(t.enabled) } }}>{mic ? '🎤 Microfone' : '🔇 Mudo'}</button>
      <button className="btn o" onClick={() => { const t = local.current?.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; setCam(t.enabled) } }}>{cam ? '📷 Câmera' : '🚫 Câmera'}</button>
      <button className="btn r" onClick={onLeave}>{isHost ? 'Encerrar' : 'Sair'}</button>
    </div>
  </div>
}
