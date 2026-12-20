// Assistente jurídico IA — rascunhos com base nos dados do sistema. Chave ANTHROPIC_API_KEY só no servidor.
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const KIND: Record<string, string> = {
  peticao_inicial: 'petição inicial', contestacao: 'contestação ou réplica', recurso: 'recurso ou contrarrazões', contrato_honorarios: 'contrato de prestação de serviços advocatícios e honorários',
  procuracao: 'procuração ad judicia e declarações', resumo_processo: 'resumo executivo do processo', analise_documento: 'análise de documento', calculo: 'estimativa de cálculo com memória de cálculo',
  parecer: 'parecer jurídico / pesquisa', livre: 'resposta à pergunta',
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  const auth = req.headers.get('Authorization') || ''
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: ok } = await db.rpc('is_member')
  if (!ok) return json({ error: 'Acesso não autorizado.' }, 401)
  const key = Deno.env.get('ANTHROPIC_API_KEY')
  if (!key) return json({ error: 'A IA ainda não foi configurada: falta o segredo ANTHROPIC_API_KEY no Supabase.' }, 503)
  const b = await req.json().catch(() => ({}))
  const prompt = String(b.prompt || '').slice(0, 8000); if (!prompt.trim()) return json({ error: 'Descreva o que precisa.' }, 400)
  const kind = KIND[b.kind] ? b.kind : 'livre'
  let ctx = ''
  if (b.client_id) {
    const { data: c } = await db.from('clients').select('name,doc,phone,email,address,notes').eq('id', b.client_id).maybeSingle()
    if (c) ctx += `\n## Cliente\n${JSON.stringify(c)}`
    const { data: cv } = await db.from('conversations').select('id,leads!inner(client_id)').eq('leads.client_id', b.client_id).limit(1)
    if (cv?.[0]) { const { data: m } = await db.from('messages').select('direction,body,created_at').eq('conversation_id', cv[0].id).order('created_at', { ascending: false }).limit(40)
      if (m?.length) ctx += `\n## Últimas mensagens do WhatsApp (in = cliente)\n` + m.reverse().map(x => `[${x.direction}] ${x.body}`).join('\n') }
  }
  if (b.client_id) {
    const { data: mt } = await db.from('meetings').select('title,starts_at,summary,notes').eq('client_id', b.client_id).order('starts_at', { ascending: false }).limit(5)
    if (mt?.length) ctx += `\n## Reuniões com o cliente (mais recentes)\n` + mt.map(x => `### ${x.title} (${String(x.starts_at).slice(0, 10)})\n${x.summary || x.notes || ''}`).join('\n').slice(0, 30000)
  }
  if (b.process_id) {
    const { data: p } = await db.from('processes').select('number,area,court,opposing_party,status,value,next_deadline,notes').eq('id', b.process_id).maybeSingle()
    const { data: ev } = await db.from('process_events').select('date,description').eq('process_id', b.process_id).order('date').limit(60)
    if (p) ctx += `\n## Processo\n${JSON.stringify(p)}\n## Andamentos\n` + (ev || []).map(e => `${e.date}: ${e.description}`).join('\n')
  }
  // documentos anexados (PDF/imagem/texto) lidos pela IA
  const blocks: any[] = []
  const ids: string[] = Array.isArray(b.document_ids) ? b.document_ids.slice(0, 5) : []
  if (ids.length) {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: docs } = await db.from('documents').select('id,name,path,mime,size').in('id', ids)
    for (const d of docs || []) {
      if ((d.size || 0) > 20e6) continue
      const { data: f } = await admin.storage.from('documentos').download(d.path); if (!f) continue
      const buf = new Uint8Array(await f.arrayBuffer())
      let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768))
      const mime = d.mime || ''
      if (mime === 'application/pdf') blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: btoa(bin) }, title: d.name })
      else if (/^image\/(png|jpeg|gif|webp)$/.test(mime)) blocks.push({ type: 'text', text: `Imagem anexada: ${d.name}` }, { type: 'image', source: { type: 'base64', media_type: mime, data: btoa(bin) } })
      else if (mime.startsWith('text/')) blocks.push({ type: 'text', text: `Documento ${d.name}:\n` + new TextDecoder().decode(buf).slice(0, 100000) })
    }
  }
  const system = `Você é assistente jurídico do escritório MC Advogados (Joinville/SC), escrevendo em português do Brasil, com linguagem técnica e formal.
Tarefa: redigir ${KIND[kind]}.
Regras: use apenas os fatos fornecidos; onde faltar dado, deixe marcador [●] ou [DADO A CONFIRMAR] em vez de inventar. Não invente números de processo, julgados, súmulas ou citações: cite apenas dispositivos legais que você tenha segurança e sinalize "[conferir jurisprudência atualizada]" quando sugerir pesquisa. Ao final, liste em "Pontos para revisão do advogado" o que precisa ser conferido. Texto puro, sem markdown.`
  const messages: any[] = []
  if (b.previous) messages.push({ role: 'user', content: 'Gere o documento.' }, { role: 'assistant', content: String(b.previous).slice(0, 60000) })
  messages.push({ role: 'user', content: [...blocks, { type: 'text', text: (ctx ? `Dados do sistema:${ctx}\n\n` : '') + (b.previous ? 'Ajuste o documento acima: ' : 'Pedido: ') + prompt }] })
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5', max_tokens: 8000, system, messages }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return json({ error: 'Erro da IA: ' + (j?.error?.message || r.status) }, 502)
  const content = (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim()
  const { data: doc } = await db.from('ai_documents').insert({ kind, title: `${KIND[kind]} · ${new Date().toLocaleDateString('pt-BR')}`, prompt, content, client_id: b.client_id, process_id: b.process_id }).select('id').single()
  return json({ content, id: doc?.id })
})
