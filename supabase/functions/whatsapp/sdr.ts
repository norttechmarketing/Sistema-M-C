// Pré-atendimento por IA: conversa, cadastra, qualifica e agenda a consulta com sala de reunião.
import { waSend, waUpload } from './wa.ts'
const TZ = '-03:00'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
function spNow() { return new Date(Date.now() - 3 * 3600e3) } // relógio de Brasília em campos UTC

async function horarios(admin: any, cfg: any) {
  const ini = Date.now() + (cfg.antecedencia_horas ?? 2) * 3600e3, fim = Date.now() + 10 * 864e5
  const { data: ev } = await admin.from('events').select('starts_at,ends_at').eq('done', false).gte('starts_at', new Date(Date.now() - 864e5).toISOString()).lte('starts_at', new Date(fim).toISOString())
  const busy = (ev || []).map((e: any) => [new Date(e.starts_at).getTime(), e.ends_at ? new Date(e.ends_at).getTime() : new Date(e.starts_at).getTime() + 3600e3])
  const dur = (cfg.duracao || 60) * 60e3, out: any[] = []
  for (let d = 0; d < 10 && out.length < 16; d++) {
    const day = new Date(spNow().getTime() + d * 864e5); const ymd = day.toISOString().slice(0, 10)
    if (!(cfg.dias || [1, 2, 3, 4, 5]).includes(new Date(ymd + 'T12:00:00Z').getUTCDay())) continue
    for (let t = new Date(`${ymd}T${cfg.inicio || '09:00'}:00${TZ}`).getTime(); t + dur <= new Date(`${ymd}T${cfg.fim || '18:00'}:00${TZ}`).getTime(); t += dur) {
      if (t < ini) continue
      if (busy.some(([a, b]: number[]) => t < b && t + dur > a)) continue
      const sp = new Date(t - 3 * 3600e3)
      out.push({ inicio: new Date(t).toISOString(), texto: `${DIAS[sp.getUTCDay()]} ${sp.toISOString().slice(8, 10)}/${sp.toISOString().slice(5, 7)} às ${sp.toISOString().slice(11, 16)}` })
    }
  }
  return out
}

const TOOLS = [
  { name: 'atualizar_cadastro', description: 'Salva dados do cliente assim que ele informar (nome completo, e-mail, CPF, cidade, área do direito, resumo do caso).',
    input_schema: { type: 'object', properties: { nome: { type: 'string' }, email: { type: 'string' }, cpf: { type: 'string' }, cidade: { type: 'string' }, area: { type: 'string' }, resumo_caso: { type: 'string' } } } },
  { name: 'qualificar', description: 'Registra a qualificação do lead: nota 0-100 de chance de contratar e etapa.',
    input_schema: { type: 'object', properties: { score: { type: 'number' }, etapa: { type: 'string', enum: ['novo', 'qualificado', 'perdido'] }, motivo: { type: 'string' } }, required: ['score', 'etapa'] } },
  { name: 'horarios_disponiveis', description: 'Lista os próximos horários livres para consulta por videochamada.', input_schema: { type: 'object', properties: {} } },
  { name: 'agendar_reuniao', description: 'Agenda a consulta no horário escolhido pelo cliente (use exatamente um "inicio" retornado por horarios_disponiveis). Cria o cadastro do cliente, a reunião, a sala e devolve o link.',
    input_schema: { type: 'object', properties: { inicio: { type: 'string' }, assunto: { type: 'string' } }, required: ['inicio', 'assunto'] } },
  { name: 'avisar_equipe', description: 'Somente se o cliente pedir explicitamente para falar com uma pessoa, ou em urgência (prisão, prazo judicial vencendo, violência). Pausa a IA nesta conversa e avisa a equipe.',
    input_schema: { type: 'object', properties: { motivo: { type: 'string' } }, required: ['motivo'] } },
]

export async function atender(admin: any, convId: string, triggerId: string) {
  await sleep(7000) // espera o cliente terminar de mandar mensagens seguidas
  const { data: last } = await admin.from('messages').select('id').eq('conversation_id', convId).eq('direction', 'in').order('created_at', { ascending: false }).limit(1).single()
  if (last?.id !== triggerId) return
  const { data: st } = await admin.from('settings').select('value').eq('key', 'ia_atendimento').maybeSingle(); const cfg = st?.value || {}
  if (!cfg.ativo) return
  const key = Deno.env.get('ANTHROPIC_API_KEY'); if (!key) return
  const { data: conv } = await admin.from('conversations').select('*').eq('id', convId).single()
  if (!conv || conv.ai_paused) return
  let { data: lead } = conv.lead_id ? await admin.from('leads').select('*').eq('id', conv.lead_id).single() : { data: null }
  if (!lead) { const ins = await admin.from('leads').insert({ name: conv.name || conv.phone, phone: conv.phone }).select('*').single(); lead = ins.data; await admin.from('conversations').update({ lead_id: lead.id }).eq('id', convId) }

  // transcreve áudios recentes do cliente
  const oa = Deno.env.get('OPENAI_API_KEY')
  const { data: hist0 } = await admin.from('messages').select('*').eq('conversation_id', convId).order('created_at', { ascending: false }).limit(40)
  const hist = (hist0 || []).reverse()
  for (const m of hist.slice(-6)) if (m.direction === 'in' && m.media_type === 'audio' && !m.transcript && m.media_path && oa) {
    const { data: f } = await admin.storage.from('whatsapp').download(m.media_path); if (!f) continue
    const fd = new FormData(); fd.append('model', 'whisper-1'); fd.append('language', 'pt'); fd.append('file', new File([await f.arrayBuffer()], 'a.ogg', { type: f.type || 'audio/ogg' }))
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: ['Bearer', oa].join(' ') }, body: fd })
    const j = await r.json().catch(() => ({})); if (j.text) { m.transcript = j.text; await admin.from('messages').update({ transcript: j.text }).eq('id', m.id) }
  }
  const lastIn = hist.filter((m: any) => m.direction === 'in').pop()
  const jaApresentou = hist.some((m: any) => m.by_ai)
  const fmt = (m: any) => m.transcript ? `(áudio) ${m.transcript}` : m.body || (m.media_type ? `[${m.media_type === 'image' ? 'imagem' : m.media_type} enviada]` : '')
  const messages: any[] = []
  for (const m of hist) { const role = m.direction === 'in' ? 'user' : 'assistant'; const t = fmt(m); if (!t) continue
    if (messages.length && messages[messages.length - 1].role === role) messages[messages.length - 1].content += '\n' + t; else messages.push({ role, content: t }) }
  if (!messages.length || messages[0].role !== 'user') messages.unshift({ role: 'user', content: '(início da conversa)' })
  if (messages[messages.length - 1].role !== 'user') return

  const agora = spNow()
  const system = `Você é ${cfg.nome || 'Sofia'}, assistente virtual de pré-atendimento da MC Advogados (Joinville/SC), no WhatsApp.
Agora: ${DIAS[agora.getUTCDay()]} ${agora.toISOString().slice(0, 16).replace('T', ' ')} (horário de Brasília).
${jaApresentou ? '' : `Esta é sua primeira resposta: comece se apresentando com esta ideia, de forma natural: "${cfg.apresentacao}"`}
Objetivo: acolher, entender o caso, coletar nome completo, e-mail e cidade, qualificar e AGENDAR a consulta por videochamada com um advogado. Conduza a conversa até o agendamento.
Estilo: mensagens curtas como no WhatsApp (1 a 3 frases), cordial, humano, sem listas longas, sem juridiquês, uma pergunta por vez. Português do Brasil.
Regras obrigatórias:
- Não dê parecer, não diga se o cliente tem ou não direito, não prometa resultado nem valores de indenização; diga que o advogado avaliará na consulta.
- Não informe preços de honorários; o advogado trata na consulta.
- Use atualizar_cadastro sempre que receber dados; qualificar quando entender o caso; horarios_disponiveis antes de oferecer horários (ofereça 2 ou 3 opções); agendar_reuniao quando o cliente escolher. Após agendar, envie o link da sala e diga que ele também receberá lembrete.
- Se o assunto não for jurídico ou for área não atendida, explique com educação e qualifique como perdido.
- Só use avisar_equipe se o cliente pedir explicitamente para falar com uma pessoa ou em urgência grave.
${cfg.instrucoes || ''}
Dados atuais do lead: ${JSON.stringify({ nome: lead.name, email: lead.email, area: lead.area, etapa: lead.stage, notas: lead.notes })}`

  const tool = async (name: string, a: any) => {
    if (name === 'atualizar_cadastro') {
      const up: any = {}; if (a.nome) up.name = a.nome; if (a.email) up.email = a.email; if (a.area) up.area = a.area
      const extra = [a.cpf && `CPF: ${a.cpf}`, a.cidade && `Cidade: ${a.cidade}`, a.resumo_caso && `Caso: ${a.resumo_caso}`].filter(Boolean).join('\n')
      if (extra) up.notes = [lead.notes, extra].filter(Boolean).join('\n')
      if (a.resumo_caso) up.ai_summary = a.resumo_caso
      await admin.from('leads').update(up).eq('id', lead.id); Object.assign(lead, up)
      if (a.nome) await admin.from('conversations').update({ name: a.nome }).eq('id', convId)
      if (lead.client_id) await admin.from('clients').update({ ...(a.nome && { name: a.nome }), ...(a.email && { email: a.email }), ...(a.cpf && { doc: a.cpf }) }).eq('id', lead.client_id)
      return 'ok'
    }
    if (name === 'qualificar') { await admin.from('leads').update({ score: Math.round(a.score), stage: a.etapa, ai_next: a.motivo || null, ai_updated_at: new Date().toISOString() }).eq('id', lead.id); return 'ok' }
    if (name === 'horarios_disponiveis') { const h = await horarios(admin, cfg); return h.length ? JSON.stringify(h.slice(0, 10)) : 'Sem horários livres nos próximos dias; avise que a equipe retornará.' }
    if (name === 'agendar_reuniao') {
      const livres = await horarios(admin, cfg); const slot = livres.find(h => h.inicio === new Date(a.inicio).toISOString())
      if (!slot) return 'Horário indisponível. Chame horarios_disponiveis e ofereça outro.'
      let clientId = lead.client_id
      if (!clientId) {
        const doc = /CPF: ([\d.\-]+)/.exec(lead.notes || '')?.[1] || null
        const c = await admin.from('clients').insert({ name: lead.name, phone: conv.phone, email: lead.email, doc, origin: lead.origin, notes: lead.notes }).select('id').single()
        clientId = c.data?.id; await admin.from('leads').update({ client_id: clientId }).eq('id', lead.id); lead.client_id = clientId
      }
      const ini = new Date(slot.inicio), fim = new Date(ini.getTime() + (cfg.duracao || 60) * 60e3)
      const ev = await admin.from('events').insert({ title: `Consulta: ${lead.name} (${a.assunto})`, kind: 'consulta', starts_at: ini.toISOString(), ends_at: fim.toISOString(), client_id: clientId, notes: 'Agendada pela IA no WhatsApp' }).select('id').single()
      const mt = await admin.from('meetings').insert({ title: `Consulta: ${a.assunto}`, client_id: clientId, lead_id: lead.id, starts_at: ini.toISOString(), event_id: ev.data?.id, host: null, notes: lead.notes }).select('room').single()
      await admin.from('leads').update({ stage: 'consulta' }).eq('id', lead.id)
      await admin.from('notifications').insert({ title: 'Consulta agendada pela IA', body: `${lead.name} · ${slot.texto} · ${a.assunto}`, link: '#reun', dedupe: 'ag:' + mt.data?.room })
      return JSON.stringify({ ok: true, quando: slot.texto, link: `${(cfg.site_url || '').replace(/\/$/, '')}/sala/${mt.data?.room}` })
    }
    if (name === 'avisar_equipe') {
      await admin.from('conversations').update({ ai_paused: true, ai_pause_reason: a.motivo }).eq('id', convId)
      await admin.from('notifications').insert({ title: 'Cliente precisa de atendimento humano', body: `${lead.name}: ${a.motivo}`, link: '#chat', dedupe: 'hu:' + convId + ':' + Date.now() })
      return 'Equipe avisada. Diga ao cliente que um advogado da equipe vai continuar o atendimento em breve.'
    }
    return 'ferramenta desconhecida'
  }

  let text = ''
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5', max_tokens: 1000, system, tools: TOOLS, messages }) })
    const j = await r.json().catch(() => ({})); if (!r.ok) { console.error('IA', j); return }
    messages.push({ role: 'assistant', content: j.content })
    const uses = (j.content || []).filter((c: any) => c.type === 'tool_use')
    text = (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim()
    if (!uses.length) break
    const results = []; for (const u of uses) results.push({ type: 'tool_result', tool_use_id: u.id, content: await tool(u.name, u.input || {}) })
    messages.push({ role: 'user', content: results })
  }
  if (!text) return
  // confere de novo: se a equipe assumiu ou chegou mensagem nova, não envia
  const { data: c2 } = await admin.from('conversations').select('ai_paused').eq('id', convId).single()
  const { data: l2 } = await admin.from('messages').select('id').eq('conversation_id', convId).eq('direction', 'in').order('created_at', { ascending: false }).limit(1).single()
  if (l2?.id !== triggerId || (c2?.ai_paused && !text.includes('equipe'))) return

  // responde em áudio quando o cliente mandou áudio (e a mensagem não tem link)
  if (cfg.voz && oa && lastIn?.media_type === 'audio' && !/https?:\/\//.test(text)) {
    try {
      const tts = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { Authorization: ['Bearer', oa].join(' '), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: cfg.voz_nome || 'coral', input: text, response_format: 'opus', instructions: 'Fale em português do Brasil, tom acolhedor e natural, ritmo de conversa.' }) })
      if (tts.ok) {
        const bytes = await tts.arrayBuffer(); const path = `out/${convId}/${crypto.randomUUID()}-ia.ogg`
        await admin.storage.from('whatsapp').upload(path, bytes, { contentType: 'audio/ogg' })
        const id = await waUpload(bytes, 'audio/ogg', 'audio.ogg'); const wa = await waSend({ to: conv.phone, type: 'audio', audio: { id } })
        await admin.from('messages').insert({ conversation_id: convId, direction: 'out', body: '', transcript: text, wa_id: wa, status: 'enviada', by_ai: true, media_path: path, media_type: 'audio', media_mime: 'audio/ogg' })
        return
      }
    } catch (e) { console.error('voz', e) }
  }
  const wa = await waSend({ to: conv.phone, type: 'text', text: { body: text } })
  await admin.from('messages').insert({ conversation_id: convId, direction: 'out', body: text, wa_id: wa, status: 'enviada', by_ai: true })
}
