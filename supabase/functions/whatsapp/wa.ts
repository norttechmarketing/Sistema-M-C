// Utilitários da API oficial do WhatsApp (Cloud API da Meta)
export const GRAPH = 'https://graph.facebook.com/v21.0'
const auth = () => ({ Authorization: ['Bearer', Deno.env.get('WA_TOKEN') || ''].join(' ') })
export async function waSend(payload: any) {
  const r = await fetch(`${GRAPH}/${Deno.env.get('WA_PHONE_ID')}/messages`, { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error?.message || String(r.status))
  return j.messages?.[0]?.id as string
}
export async function waUpload(bytes: ArrayBuffer, mime: string, name: string) {
  const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', mime); fd.append('file', new Blob([bytes], { type: mime }), name)
  const r = await fetch(`${GRAPH}/${Deno.env.get('WA_PHONE_ID')}/media`, { method: 'POST', headers: auth(), body: fd })
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.id) throw new Error(j?.error?.message || String(r.status))
  return j.id as string
}
export async function waDownload(id: string) {
  const meta = await fetch(`${GRAPH}/${id}`, { headers: auth() }).then(r => r.json()).catch(() => null)
  if (!meta?.url) return null
  const bin = await fetch(meta.url, { headers: auth() }); if (!bin.ok) return null
  return { bytes: await bin.arrayBuffer(), mime: (meta.mime_type || bin.headers.get('content-type') || 'application/octet-stream').split(';')[0] as string }
}
