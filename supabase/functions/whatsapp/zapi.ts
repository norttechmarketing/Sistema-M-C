// Webhook da Z-API (formato "ReceivedCallback" / "MessageStatusCallback").
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'video/mp4': 'mp4', 'application/pdf': 'pdf' }
const STATUS: Record<string, string> = { SENT: 'sent', RECEIVED: 'delivered', DELIVERED: 'delivered', READ: 'read', READ_BY_ME: 'read', PLAYED: 'read' }

async function baixar(admin: any, url: string, path: string, mime?: string) {
  try {
    const r = await fetch(url); if (!r.ok) return null
    const m = (mime || r.headers.get('content-type') || 'application/octet-stream').split(';')[0]
    const full = `${path}.${EXT[m] || url.split('?')[0].split('.').pop()?.slice(0, 5) || 'bin'}`
    const { error } = await admin.storage.from('whatsapp').upload(full, await r.arrayBuffer(), { contentType: m, upsert: true })
    return error ? null : { path: full, mime: m }
  } catch { return null }
}

export async function zapiWebhook(admin: any, p: any): Promise<{ conv: string; msg: string } | null> {
  await admin.from('webhook_log').insert({ source: 'zapi', payload: p })
  if (p.type === 'MessageStatusCallback') {
    const st = STATUS[p.status]; if (st && Array.isArray(p.ids)) await admin.from('messages').update({ status: st }).in('wa_id', p.ids)
    return null
  }
  if (p.type !== 'ReceivedCallback') return null
  if (p.isGroup || p.isNewsletter || p.broadcast || p.isStatusReply || p.isEdit) return null
  const phone = String(p.phone || '').replace(/\D/g, ''); if (phone.length < 10) return null
  if (p.fromMe && p.fromApi) return null // enviada pelo próprio sistema (já registrada)

  const kind = p.audio ? 'audio' : p.image ? 'image' : p.video ? 'video' : p.document ? 'document' : p.sticker ? 'sticker' : null
  const media = kind ? (p[kind] || {}) : null
  const url = media?.audioUrl || media?.imageUrl || media?.videoUrl || media?.documentUrl || media?.stickerUrl
  const body = p.text?.message || media?.caption || p.buttonsResponseMessage?.message || p.listResponseMessage?.title || p.reaction?.value ||
    (p.location ? `📍 ${p.location.latitude},${p.location.longitude}` : p.contact ? `[contato] ${p.contact.displayName || ''}` : kind ? '' : '[mensagem]')
  const ad = p.externalAdReply || null
  const name = p.fromMe ? null : (p.senderName || p.chatName || null)

  let { data: c } = await admin.from('conversations').select('id,lead_id,unread').eq('phone', phone).maybeSingle()
  if (!c) {
    const { data: lead } = await admin.from('leads').insert({ name: name || phone, phone, origin: ad ? 'meta' : 'outro',
      fbclid: ad?.ctwaClid || null, ad_id: ad?.sourceType === 'ad' ? (ad.sourceId || null) : null, ad_headline: ad?.title || null, ad_source_url: ad?.sourceUrl || null,
      notes: ad ? `Anúncio: ${ad.title || ad.sourceId || ''}` : null }).select('id').single()
    const ins = await admin.from('conversations').insert({ phone, name, lead_id: lead?.id }).select('id,lead_id,unread').single(); c = ins.data
  } else if (ad && c.lead_id) {
    await admin.from('leads').update({ fbclid: ad.ctwaClid || null, ad_id: ad.sourceType === 'ad' ? ad.sourceId : null, ad_headline: ad.title || null, ad_source_url: ad.sourceUrl || null })
      .eq('id', c.lead_id).is('fbclid', null).in('origin', ['outro', 'organico'])
    await admin.from('leads').update({ origin: 'meta' }).eq('id', c.lead_id).in('origin', ['outro', 'organico'])
  }
  if (!c) return null
  const saved = url ? await baixar(admin, url, `${p.fromMe ? 'out' : 'in'}/${c.id}/${p.messageId}`, media?.mimeType) : null
  const row = { conversation_id: c.id, direction: p.fromMe ? 'out' : 'in', body: body || (kind && !saved ? `[${kind} não pôde ser baixado]` : ''), wa_id: p.messageId,
    status: p.fromMe ? 'enviada' : 'recebida', media_path: saved?.path || null, media_type: kind, media_mime: saved?.mime || media?.mimeType || null, media_name: p.document?.fileName || null,
    created_at: p.momment ? new Date(p.momment).toISOString() : undefined }
  const { data: msg, error } = await admin.from('messages').insert(row).select('id').single()
  if (error) return null // repetida
  if (p.fromMe) { // equipe respondeu pelo celular: IA pausa nesta conversa
    await admin.from('conversations').update({ ai_paused: true, ai_pause_reason: 'equipe respondeu pelo celular' }).eq('id', c.id)
    return null
  }
  await admin.from('conversations').update({ unread: (c.unread || 0) + 1, last_message_at: new Date().toISOString(), ...(name ? { name } : {}) }).eq('id', c.id)
  return { conv: c.id, msg: msg.id }
}
