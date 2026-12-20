// WhatsApp Business (Cloud API oficial da Meta): webhook de recebimento + envio pelo sistema.
// Segredos: WA_TOKEN, WA_PHONE_ID, WA_VERIFY_TOKEN, WA_APP_SECRET (assinatura do webhook).
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const URL_ = Deno.env.get('SUPABASE_URL')!
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

async function validSig(raw: string, sig: string | null) {
  const secret = Deno.env.get('WA_APP_SECRET'); if (!secret) return false
  if (!sig?.startsWith('sha256=')) return false
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const h = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw)))).map(b => b.toString(16).padStart(2, '0')).join('')
  return h === sig.slice(7)
}

const MEDIA = ['image', 'audio', 'video', 'document', 'sticker']
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr', 'video/mp4': 'mp4', 'video/3gpp': '3gp', 'application/pdf': 'pdf' }
async function baixarMidia(id: string, path: string) {
  const token = Deno.env.get('WA_TOKEN'); if (!token) return null
  const meta = await fetch(`https://graph.facebook.com/v21.0/${id}`, { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json()).catch(() => null)
  if (!meta?.url) return null
  const bin = await fetch(meta.url, { headers: { Authorization: 'Bearer ' + token } }); if (!bin.ok) return null
  const mime = (meta.mime_type || bin.headers.get('content-type') || 'application/octet-stream').split(';')[0]
  const full = `${path}.${EXT[mime] || 'bin'}`
  const { error } = await admin.storage.from('whatsapp').upload(full, await bin.arrayBuffer(), { contentType: mime, upsert: true })
  return error ? null : { path: full, mime }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const u = new URL(req.url)
  // verificação do webhook pela Meta
  if (req.method === 'GET') {
    if (u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === Deno.env.get('WA_VERIFY_TOKEN')) return new Response(u.searchParams.get('hub.challenge') || '')
    return new Response('forbidden', { status: 403 })
  }
  const auth = req.headers.get('Authorization')
  // envio pelo sistema (usuário logado)
  if (auth?.startsWith('Bearer ') && !req.headers.get('x-hub-signature-256')) {
    const db = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: ok } = await db.rpc('is_member'); if (!ok) return json({ error: 'Acesso não autorizado.' }, 401)
    const token = Deno.env.get('WA_TOKEN'), phoneId = Deno.env.get('WA_PHONE_ID')
    if (!token || !phoneId) return json({ error: 'WhatsApp oficial ainda não conectado (faltam WA_TOKEN e WA_PHONE_ID no Supabase).' }, 503)
    const { conversation_id, body = '', media_path, media_type, media_name } = await req.json().catch(() => ({}))
    if (!conversation_id || (!String(body).trim() && !media_path)) return json({ error: 'Mensagem vazia.' }, 400)
    const { data: c } = await db.from('conversations').select('id,phone').eq('id', conversation_id).maybeSingle()
    if (!c) return json({ error: 'Conversa não encontrada.' }, 404)
    const { data: user } = await db.auth.getUser()
    let payload: any = { messaging_product: 'whatsapp', to: c.phone, type: 'text', text: { body: String(body).slice(0, 4096) } }
    let mime: string | null = null
    if (media_path) {
      if (!MEDIA.includes(media_type) || !String(media_path).startsWith('out/')) return json({ error: 'Arquivo inválido.' }, 400)
      const { data: f } = await admin.storage.from('whatsapp').download(media_path); if (!f) return json({ error: 'Arquivo não encontrado.' }, 404)
      mime = f.type || 'application/octet-stream'
      const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', mime); fd.append('file', new Blob([await f.arrayBuffer()], { type: mime }), media_name || 'arquivo')
      const up = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/media`, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd })
      const uj = await up.json().catch(() => ({})); if (!up.ok || !uj.id) return json({ error: 'WhatsApp recusou o arquivo: ' + (uj?.error?.message || up.status) }, 502)
      const obj: any = { id: uj.id }
      if (body && media_type !== 'audio' && media_type !== 'sticker') obj.caption = String(body).slice(0, 1024)
      if (media_type === 'document') obj.filename = media_name || 'documento'
      payload = { messaging_product: 'whatsapp', to: c.phone, type: media_type, [media_type]: obj }
    }
    const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return json({ error: 'WhatsApp recusou: ' + (j?.error?.message || r.status) }, 502)
    await admin.from('messages').insert({ conversation_id, direction: 'out', body, wa_id: j.messages?.[0]?.id, status: 'enviada', sent_by: user.user?.id, media_path: media_path || null, media_type: media_path ? media_type : null, media_mime: mime, media_name: media_name || null })
    await admin.from('conversations').update({ last_message_at: new Date().toISOString() }).eq('id', conversation_id)
    return json({ ok: true })
  }
  // webhook da Meta (mensagens recebidas e status)
  const raw = await req.text()
  if (!(await validSig(raw, req.headers.get('x-hub-signature-256')))) return new Response('assinatura inválida', { status: 401 })
  const p = JSON.parse(raw || '{}')
  for (const e of p.entry || []) for (const ch of e.changes || []) {
    const v = ch.value || {}
    for (const st of v.statuses || []) await admin.from('messages').update({ status: st.status }).eq('wa_id', st.id)
    for (const m of v.messages || []) {
      const phone = m.from, name = v.contacts?.find((x: any) => x.wa_id === phone)?.profile?.name
      const isMedia = MEDIA.includes(m.type)
      const body = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || m[m.type]?.caption || (isMedia ? '' : m.type === 'location' ? `📍 ${m.location?.latitude},${m.location?.longitude}` : `[${m.type}]`)
      let { data: c } = await admin.from('conversations').select('id,lead_id,unread').eq('phone', phone).maybeSingle()
      if (!c) {
        const ref = m.referral // anúncio clique-para-WhatsApp da Meta
        const { data: lead } = await admin.from('leads').insert({ name: name || phone, phone, origin: ref ? 'meta' : 'outro', fbclid: ref?.ctwa_clid || null, notes: ref ? `Anúncio: ${ref.headline || ref.source_id || ''}` : null }).select('id').single()
        const ins = await admin.from('conversations').insert({ phone, name, lead_id: lead?.id }).select('id,lead_id,unread').single(); c = ins.data
      }
      if (!c) continue
      let media: any = null
      if (isMedia && m[m.type]?.id) media = await baixarMidia(m[m.type].id, `in/${c.id}/${m.id}`)
      const { error } = await admin.from('messages').insert({ conversation_id: c.id, direction: 'in', body: body || (isMedia && !media ? `[${m.type} não pôde ser baixado]` : ''), wa_id: m.id, status: 'recebida',
        media_path: media?.path || null, media_type: isMedia ? m.type : null, media_mime: media?.mime || m[m.type]?.mime_type || null, media_name: m.document?.filename || null })
      if (!error) await admin.from('conversations').update({ unread: (c.unread || 0) + 1, last_message_at: new Date().toISOString(), name: name || undefined }).eq('id', c.id)
    }
  }
  return json({ ok: true })
})
