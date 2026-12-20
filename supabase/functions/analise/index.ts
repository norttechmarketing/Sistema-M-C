// IA nas conversas: nota do lead, resumo, intenção, sentimento, próximo passo e sugestão de resposta.
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } })
  const { data: ok } = await db.rpc('is_member'); if (!ok) return json({ error: 'Acesso não autorizado.' }, 401)
  const key = Deno.env.get('ANTHROPIC_API_KEY'); if (!key) return json({ error: 'A IA ainda não foi configurada: falta o segredo ANTHROPIC_API_KEY no Supabase.' }, 503)
  const { conversation_id } = await req.json().catch(() => ({}))
  const { data: c } = await db.from('conversations').select('id,name,phone,lead_id,leads(name,area,stage,origin,notes)').eq('id', conversation_id).maybeSingle()
  if (!c) return json({ error: 'Conversa não encontrada.' }, 404)
  const { data: m } = await db.from('messages').select('direction,body,created_at').eq('conversation_id', c.id).order('created_at', { ascending: false }).limit(60)
  if (!m?.length) return json({ error: 'A conversa ainda não tem mensagens.' }, 400)
  const hist = m.reverse().map(x => `${x.direction === 'in' ? 'CLIENTE' : 'ESCRITÓRIO'}: ${x.body}`).join('\n')
  const system = `Você analisa conversas de WhatsApp do escritório MC Advogados (Joinville/SC) com potenciais clientes. Responda SOMENTE um JSON válido, sem texto fora dele, com as chaves:
score (0-100, chance de virar contrato), resumo (até 3 frases), area (área do direito provável), intencao (curta), sentimento ("positivo"|"neutro"|"negativo"), proximo_passo (ação concreta para o atendente), sugestao (próxima mensagem a enviar ao cliente: cordial, curta, sem prometer resultado de processo, conforme o Código de Ética da OAB).`
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5', max_tokens: 1200, system, messages: [{ role: 'user', content: `Lead: ${JSON.stringify(c.leads || { name: c.name })}\n\nConversa:\n${hist}` }] }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return json({ error: 'Erro da IA: ' + (j?.error?.message || r.status) }, 502)
  const txt = (j.content || []).map((x: any) => x.text || '').join('')
  let a: any; try { a = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)) } catch { return json({ error: 'A IA respondeu fora do formato. Tente de novo.' }, 502) }
  const score = Math.max(0, Math.min(100, Math.round(Number(a.score) || 0)))
  if (c.lead_id) await db.from('leads').update({ score, ai_summary: a.resumo, ai_next: a.proximo_passo, ai_intent: a.intencao, ai_sentiment: a.sentimento, ai_updated_at: new Date().toISOString(), ...(a.area && !(c.leads as any)?.area ? { area: a.area } : {}) }).eq('id', c.lead_id)
  await db.from('conversations').update({ ai_suggestion: a.sugestao }).eq('id', c.id)
  return json({ ...a, score })
})
