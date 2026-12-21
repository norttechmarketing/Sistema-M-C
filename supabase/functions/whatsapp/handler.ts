// WhatsApp Business (Cloud API oficial da Meta): webhook de recebimento, envio pelo sistema e pré-atendimento por IA.
// Segredos: WA_TOKEN, WA_PHONE_ID, WA_VERIFY_TOKEN, WA_APP_SECRET; IA: ANTHROPIC_API_KEY, OPENAI_API_KEY (áudio).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendText, sendMedia, waDownload, provider, loadCfg } from './wa.ts'
import { zapiWebhook } from './zapi.ts'
import { atender } from './sdr.ts'
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const URL_ = Deno.env.get('SUPABASE_URL')!
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const MEDIA = ['image', 'audio', 'video', 'document', 'sticker']
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr', 'video/mp4': 'mp4', 'video/3gpp': '3gp', 'application/pdf': 'pdf' }

async function validSig(raw: string, sig: string | null) {
  const secret = Deno.env.get('WA_APP_SECRET'); if (!secret || !sig?.startsWith('sha256=')) return false
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const h = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw)))).map(b => b.toString(16).padStart(2, '0')).join('')
  return h === sig.slice(7)
}
async function baixarMidia(id: string, path: string) {
  const d = await waDownload(id); if (!d) return null
  const full = `${path}.${EXT[d.mime] || 'bin'}`
  const { error } = await admin.storage.from('whatsapp').upload(full, d.bytes, { contentType: d.mime, upsert: true })
  return error ? null : { path: full, mime: d.mime }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  await loadCfg(admin)
  const u = new URL(req.url)
  if (req.method === 'GET') {
    if (u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === Deno.env.get('WA_VERIFY_TOKEN')) return new Response(u.searchParams.get('hub.challenge') || '')
    return new Response('forbidden', { status: 403 })
  }
  const authH = req.headers.get('Authorization')
  // envio pelo sistema (usuário logado): a equipe assume a conversa e a IA pausa
  if (authH?.toLowerCase().startsWith('bearer') && !req.headers.get('x-hub-signature-256')) {
    const db = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authH } } })
    const { data: ok } = await db.rpc('is_member'); if (!ok) return json({ error: 'Acesso não autorizado.' }, 401)
    if (!provider()) return json({ error: 'WhatsApp ainda não conectado (configure a Z-API ou a API oficial no Supabase).' }, 503)
    const { conversation_id, body = '', media_path, media_type, media_name, reply_to } = await req.json().catch(() => ({}))
    if (!conversation_id || (!String(body).trim() && !media_path)) return json({ error: 'Mensagem vazia.' }, 400)
    const { data: c } = await db.from('conversations').select('id,phone').eq('id', conversation_id).maybeSingle()
    if (!c) return json({ error: 'Conversa não encontrada.' }, 404)
    const { data: user } = await db.auth.getUser()
    let mime: string | null = null
    try {
      let wa: string
      if (media_path) {
        if (!MEDIA.includes(media_type) || !String(media_path).startsWith('out/')) return json({ error: 'Arquivo inválido.' }, 400)
        const { data: f } = await admin.storage.from('whatsapp').download(media_path); if (!f) return json({ error: 'Arquivo não encontrado.' }, 404)
        mime = f.type || 'application/octet-stream'
        wa = await sendMedia(c.phone, media_type, await f.arrayBuffer(), mime, media_name || 'arquivo', String(body))
      } else {
        const rw = reply_to ? (await admin.from('messages').select('wa_id').eq('id', reply_to).maybeSingle()).data?.wa_id : undefined
        wa = await sendText(c.phone, String(body).slice(0, 4096), rw || undefined)
      }
      await admin.from('messages').insert({ conversation_id, direction: 'out', body, wa_id: wa, status: 'enviada', sent_by: user.user?.id, reply_to: reply_to || null, media_path: media_path || null, media_type: media_path ? media_type : null, media_mime: mime, media_name: media_name || null })
      await admin.from('conversations').update({ ai_paused: true, ai_pause_reason: 'equipe assumiu a conversa' }).eq('id', conversation_id)
      return json({ ok: true })
    } catch (e) { return json({ error: 'WhatsApp recusou: ' + (e as Error).message }, 502) }
  }
  // webhook da Z-API: .../whatsapp?zapi=CHAVE
  if (u.searchParams.has('zapi')) {
    const { data: zs } = await admin.from('settings').select('value').eq('key', 'zapi').maybeSingle()
    if (!zs?.value?.webhook_key || u.searchParams.get('zapi') !== zs.value.webhook_key) return new Response('forbidden', { status: 403 })
    const payload = await req.json().catch(() => null); if (!payload) return json({ ok: true })
    const r = await zapiWebhook(admin, payload)
    if (r) EdgeRuntime.waitUntil(atender(admin, r.conv, r.msg).catch(err => console.error('atendimento IA', err)))
    return json({ ok: true })
  }
  // webhook da Meta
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
        const { data: lead } = await admin.from('leads').insert({ name: name || phone, phone, origin: ref ? 'meta' : 'outro', fbclid: ref?.ctwa_clid || null, ad_id: ref?.source_type === 'ad' ? ref.source_id : null, ad_headline: ref?.headline || null, ad_source_url: ref?.source_url || null, notes: ref ? `Anúncio: ${ref.headline || ref.source_id || ''}` : null }).select('id').single()
        const ins = await admin.from('conversations').insert({ phone, name, lead_id: lead?.id }).select('id,lead_id,unread').single(); c = ins.data
      }
      if (!c) continue
      let media: any = null
      if (isMedia && m[m.type]?.id) media = await baixarMidia(m[m.type].id, `in/${c.id}/${m.id}`)
      const { data: msg, error } = await admin.from('messages').insert({ conversation_id: c.id, direction: 'in', body: body || (isMedia && !media ? `[${m.type} não pôde ser baixado]` : ''), wa_id: m.id, status: 'recebida',
        media_path: media?.path || null, media_type: isMedia ? m.type : null, media_mime: media?.mime || m[m.type]?.mime_type || null, media_name: m.document?.filename || null }).select('id').single()
      if (error) continue // mensagem repetida
      await admin.from('conversations').update({ unread: (c.unread || 0) + 1, last_message_at: new Date().toISOString(), ...(name ? { name } : {}) }).eq('id', c.id)
      EdgeRuntime.waitUntil(atender(admin, c.id, msg.id).catch(err => console.error('atendimento IA', err)))
    }
  }
  return json({ ok: true })
})
