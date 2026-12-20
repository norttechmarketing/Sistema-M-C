// Reuniões: transcreve o áudio gravado (Whisper, se houver OPENAI_API_KEY) e gera ata/resumo com a IA (ANTHROPIC_API_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } })
  const { data: ok } = await db.rpc('is_member'); if (!ok) return json({ error: 'Acesso não autorizado.' }, 401)
  const { meeting_id } = await req.json().catch(() => ({}))
  const { data: m } = await db.from('meetings').select('*,clients(name)').eq('id', meeting_id).maybeSingle()
  if (!m) return json({ error: 'Reunião não encontrada.' }, 404)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  let transcript = m.transcript || ''
  const oa = Deno.env.get('OPENAI_API_KEY')
  if (!transcript && m.audio_path && oa) {
    await db.from('meetings').update({ ai_status: 'transcrevendo' }).eq('id', m.id)
    const { data: f } = await admin.storage.from('reunioes').download(m.audio_path)
    if (f) {
      if (f.size > 25e6) return json({ error: 'Áudio acima de 25 MB: reunião longa demais para transcrever de uma vez.' }, 413)
      const fd = new FormData(); fd.append('model', 'whisper-1'); fd.append('language', 'pt'); fd.append('file', new File([await f.arrayBuffer()], 'audio.webm', { type: f.type || 'audio/webm' }))
      const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + oa }, body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { await db.from('meetings').update({ ai_status: 'erro na transcrição' }).eq('id', m.id); return json({ error: 'Erro na transcrição: ' + (j?.error?.message || r.status) }, 502) }
      transcript = j.text || ''
      await db.from('meetings').update({ transcript }).eq('id', m.id)
    }
  }
  const key = Deno.env.get('ANTHROPIC_API_KEY')
  if (!key) { await db.from('meetings').update({ ai_status: transcript ? 'transcrita' : 'sem IA configurada' }).eq('id', m.id); return json({ error: 'Falta o segredo ANTHROPIC_API_KEY para gerar o resumo.' + (transcript ? ' A transcrição foi salva.' : '') }, 503) }
  if (!transcript && !m.notes) return json({ error: 'Sem transcrição nem anotações para resumir.' + (!oa && m.audio_path ? ' Para transcrever o áudio, cadastre OPENAI_API_KEY.' : '') }, 400)
  await db.from('meetings').update({ ai_status: 'resumindo' }).eq('id', m.id)
  const system = `Você é assistente do escritório MC Advogados. Gere a ATA da reunião em português, texto puro, com as seções: Resumo; Fatos relatados pelo cliente; Pontos jurídicos discutidos; Decisões e combinados; Próximos passos (com responsável e prazo, se mencionados); Documentos pendentes. Use somente o que está na transcrição e nas anotações; não invente.`
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5', max_tokens: 4000, system,
      messages: [{ role: 'user', content: `Reunião: ${m.title}\nCliente: ${m.clients?.name || '—'}\nData: ${m.starts_at}\n\nAnotações do advogado:\n${m.notes || '(nenhuma)'}\n\nTranscrição:\n${transcript.slice(0, 150000) || '(sem gravação)'}` }] }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) { await db.from('meetings').update({ ai_status: 'erro no resumo' }).eq('id', m.id); return json({ error: 'Erro da IA: ' + (j?.error?.message || r.status) }, 502) }
  const summary = (j.content || []).map((c: any) => c.text || '').join('').trim()
  await db.from('meetings').update({ summary, ai_status: 'pronto' }).eq('id', m.id)
  return json({ summary, transcript })
})
