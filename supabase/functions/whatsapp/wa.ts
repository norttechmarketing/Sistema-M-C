// Envio/recebimento de WhatsApp: API oficial da Meta (Cloud API) ou Z-API.
// Meta: WA_TOKEN, WA_PHONE_ID. Z-API: ZAPI_INSTANCE, ZAPI_TOKEN, ZAPI_CLIENT_TOKEN. Se a Z-API estiver configurada, ela é usada.
export const GRAPH = 'https://graph.facebook.com/v21.0'
// credenciais: segredos do Supabase ou, se não houver, a tabela agency_settings (chave 'zapi_cred', só agência/servidor leem)
let DB: Record<string, string> = {}
export async function loadCfg(admin: any) { const { data } = await admin.from('agency_settings').select('value').eq('key', 'zapi_cred').maybeSingle(); DB = data?.value || {} }
const env = (k: string) => DB[k] || Deno.env.get(k) || ''
export const provider = () => env('ZAPI_INSTANCE') && env('ZAPI_TOKEN') ? 'zapi' : env('WA_TOKEN') && env('WA_PHONE_ID') ? 'meta' : null
const metaAuth = () => ({ Authorization: ['Bearer', env('WA_TOKEN')].join(' ') })

async function metaSend(payload: any) {
  const r = await fetch(`${GRAPH}/${env('WA_PHONE_ID')}/messages`, { method: 'POST', headers: { ...metaAuth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }) })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j?.error?.message || String(r.status))
  return j.messages?.[0]?.id as string
}
async function metaUpload(bytes: ArrayBuffer, mime: string, name: string) {
  const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', mime); fd.append('file', new Blob([bytes], { type: mime }), name)
  const r = await fetch(`${GRAPH}/${env('WA_PHONE_ID')}/media`, { method: 'POST', headers: metaAuth(), body: fd })
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.id) throw new Error(j?.error?.message || String(r.status))
  return j.id as string
}
export async function waDownload(id: string) {
  const meta = await fetch(`${GRAPH}/${id}`, { headers: metaAuth() }).then(r => r.json()).catch(() => null)
  if (!meta?.url) return null
  const bin = await fetch(meta.url, { headers: metaAuth() }); if (!bin.ok) return null
  return { bytes: await bin.arrayBuffer(), mime: (meta.mime_type || bin.headers.get('content-type') || 'application/octet-stream').split(';')[0] as string }
}

async function zapi(path: string, body: any) {
  const r = await fetch(`https://api.z-api.io/instances/${env('ZAPI_INSTANCE')}/token/${env('ZAPI_TOKEN')}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(env('ZAPI_CLIENT_TOKEN') && { 'Client-Token': env('ZAPI_CLIENT_TOKEN') }) }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j?.error || j?.message || String(r.status))
  return (j.messageId || j.id || j.zaapId) as string
}
const b64 = (bytes: ArrayBuffer) => { const u = new Uint8Array(bytes); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }

// Z-API Omni (painel novo): https://api.omni.z-api.io/v1/channels/{canal}/messages com a Secret Key (sk_...) como Bearer
const isOmni = () => env('ZAPI_CLIENT_TOKEN').startsWith('sk_')
async function omni(content: any, phone: string, reply?: string) {
  if (reply) content.messageIdReply = reply
  const r = await fetch(`https://api.omni.z-api.io/v1/channels/${env('ZAPI_INSTANCE')}/messages`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: ['Bearer', env('ZAPI_CLIENT_TOKEN')].join(' ') },
    body: JSON.stringify({ recipient: { identifier: phone }, content }) })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j?.message || j?.error?.message || j?.error || String(r.status))
  return j.messageId as string
}

export async function sendText(phone: string, text: string, reply?: string) {
  if (provider() === 'zapi' && isOmni()) return omni({ type: 'TEXT', body: { message: text } }, phone, reply)
  if (provider() === 'zapi') return zapi('send-text', { phone, message: text, ...(reply && { messageId: reply }) })
  return metaSend({ to: phone, type: 'text', text: { body: text }, ...(reply && { context: { message_id: reply } }) })
}
export async function sendMedia(phone: string, type: string, bytes: ArrayBuffer, mime: string, name: string, caption = '') {
  if (provider() === 'zapi' && isOmni()) {
    const ext = (name.includes('.') ? name.split('.').pop()! : (mime.split('/')[1] || 'bin')).toLowerCase()
    const T: Record<string, string> = { image: 'IMAGE', audio: 'AUDIO', video: 'VIDEO', sticker: 'STICKER', document: 'DOCUMENT' }
    return omni({ type: T[type] || 'DOCUMENT', attachments: [{ url: `data:${mime};base64,${b64(bytes)}`, name: name.replace(/\.[^.]+$/, ''), extension: ext, ...(caption && type !== 'audio' ? { caption } : {}) }] }, phone)
  }
  if (provider() === 'zapi') {
    const data = `data:${mime};base64,${b64(bytes)}`
    if (type === 'image') return zapi('send-image', { phone, image: data, caption })
    if (type === 'audio') return zapi('send-audio', { phone, audio: data, waveform: true })
    if (type === 'video') return zapi('send-video', { phone, video: data, caption })
    if (type === 'sticker') return zapi('send-sticker', { phone, sticker: data })
    const ext = (name.split('.').pop() || 'pdf').toLowerCase()
    return zapi(`send-document/${ext}`, { phone, document: data, fileName: name, caption })
  }
  const obj: any = { id: await metaUpload(bytes, mime, name) }
  if (caption && type !== 'audio' && type !== 'sticker') obj.caption = caption.slice(0, 1024)
  if (type === 'document') obj.filename = name
  return metaSend({ to: phone, type, [type]: obj })
}
