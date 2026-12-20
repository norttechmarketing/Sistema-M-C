// NortTrack: links rastreáveis, script de site, envio de conversões (Meta) e gastos de anúncios.
import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-cron', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const G = 'https://graph.facebook.com/v21.0'
const PARAMS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, '0')).join('')
const cfg = async (k: string) => (await admin.from('agency_settings').select('value').eq('key', k).maybeSingle()).data?.value || {}

async function clique(req: Request, slug: string, u: URL) {
  const { data: l } = await admin.from('track_links').select('*').eq('slug', slug).eq('active', true).maybeSingle()
  if (!l) return new Response('Link não encontrado', { status: 404 })
  const code = crypto.randomUUID().replace(/-/g, '').slice(0, 6)
  const p = (k: string) => u.searchParams.get(k) || null
  const fbclid = p('fbclid')
  await admin.from('track_clicks').insert({ link_id: l.id, code, gclid: p('gclid'), gbraid: p('gbraid'), wbraid: p('wbraid'), fbclid,
    fbc: p('fbc') || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : null), fbp: p('fbp'),
    utm_source: p('utm_source') || l.utm_source, utm_medium: p('utm_medium') || l.utm_medium, utm_campaign: p('utm_campaign') || l.utm_campaign,
    utm_content: p('utm_content') || l.utm_content, utm_term: p('utm_term'), referrer: p('ref') || req.headers.get('referer'), landing: p('page'),
    ip: req.headers.get('x-forwarded-for')?.split(',')[0] || null, user_agent: req.headers.get('user-agent') })
  const text = `${p('text') || l.message || ''} #${code}`.trim()
  return new Response(null, { status: 302, headers: { Location: `https://wa.me/${l.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, 'Cache-Control': 'no-store' } })
}

function script(base: string) {
  return `(function(){try{var s=document.currentScript,L=s&&s.getAttribute('data-link');if(!L)return;var K=${JSON.stringify(PARAMS)},q=new URLSearchParams(location.search),d={};
try{d=JSON.parse(localStorage.getItem('_nt')||'{}')}catch(e){}var n=0;K.forEach(function(k){var v=q.get(k);if(v){d[k]=v;n++}});if(n){d._t=Date.now();try{localStorage.setItem('_nt',JSON.stringify(d))}catch(e){}}
if(d._t&&Date.now()-d._t>90*864e5)d={};var c=document.cookie.match(/_fbp=([^;]+)/),f=document.cookie.match(/_fbc=([^;]+)/);
function go(e){var a=e.target.closest&&e.target.closest('a[href*="wa.me"],a[href*="api.whatsapp.com"],a[href*="whatsapp://"],[data-norttrack]');if(!a)return;e.preventDefault();
var h=a.getAttribute('href')||'',t='';try{t=new URL(h,location.href).searchParams.get('text')||''}catch(x){}var u=new URLSearchParams();K.forEach(function(k){if(d[k])u.set(k,d[k])});
if(c)u.set('fbp',c[1]);if(f)u.set('fbc',f[1]);if(t)u.set('text',t);u.set('page',location.href.split('?')[0]);if(document.referrer)u.set('ref',document.referrer);
var url='${base}/l/'+L+'?'+u.toString();if(a.target==='_blank')window.open(url,'_blank');else location.href=url}
document.addEventListener('click',go,true)}catch(e){}})();`
}

// envia eventos pendentes para a Meta (API de Conversões)
async function enviar() {
  const m = await cfg('meta'); const out = { enviados: 0, erros: 0, ignorados: 0 }
  if (!m.dataset_id || !m.token) return { ...out, aviso: 'Configure o Dataset/Pixel e o token da Meta.' }
  const MSG: Record<string, string> = { Lead: 'LeadSubmitted', QualifiedLead: 'QualifiedLead', Purchase: 'Purchase', ...(m.map_msg || {}) }
  const { data: evs } = await admin.from('conversion_events').select('*,leads(phone,fbclid,value,track_code,created_at)').eq('platform', 'meta').eq('status', 'pendente').lt('attempts', 5).order('created_at').limit(200)
  for (const e of evs || []) {
    const l = e.leads || {}; const ph = String(l.phone || '').replace(/\D/g, '')
    let ck: any = null; if (l.track_code) ck = (await admin.from('track_clicks').select('fbc,fbp,ip,user_agent,landing').eq('code', l.track_code).maybeSingle()).data
    const ctwa = l.fbclid && !ck ? l.fbclid : null
    let ev: any
    if (ctwa) {
      if (!MSG[e.event]) { await admin.from('conversion_events').update({ status: 'ignorado', error: 'evento não suportado em mensagens' }).eq('id', e.id); out.ignorados++; continue }
      if (!m.waba_id) { await admin.from('conversion_events').update({ error: 'falta o ID da conta do WhatsApp (WABA)' }).eq('id', e.id); out.erros++; continue }
      ev = { event_name: MSG[e.event], event_time: Math.floor(new Date(e.created_at).getTime() / 1000), action_source: 'business_messaging', messaging_channel: 'whatsapp',
        user_data: { whatsapp_business_account_id: m.waba_id, ctwa_clid: ctwa, ...(ph && { ph: [await sha(ph)] }) } }
    } else if (ck?.fbc || ck?.fbp || ph) {
      ev = { event_name: e.event === 'QualifiedLead' ? 'Lead' : e.event, event_id: e.id, event_time: Math.floor(new Date(e.created_at).getTime() / 1000), action_source: 'chat',
        user_data: { ...(ph && { ph: [await sha(ph)] }), ...(ck?.fbc && { fbc: ck.fbc }), ...(ck?.fbp && { fbp: ck.fbp }), ...(ck?.ip && { client_ip_address: ck.ip }), ...(ck?.user_agent && { client_user_agent: ck.user_agent }) } }
    } else { await admin.from('conversion_events').update({ status: 'ignorado', error: 'sem dado de clique' }).eq('id', e.id); out.ignorados++; continue }
    if (e.value) ev.custom_data = { currency: 'BRL', value: Number(e.value) }
    const r = await fetch(`${G}/${m.dataset_id}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: [ev], access_token: m.token, ...(m.test_code && { test_event_code: m.test_code }) }) })
    const j = await r.json().catch(() => ({}))
    if (r.ok) { await admin.from('conversion_events').update({ status: 'enviado', sent_at: new Date().toISOString(), error: null, payload: ev, attempts: e.attempts + 1 }).eq('id', e.id); out.enviados++ }
    else { await admin.from('conversion_events').update({ error: j?.error?.error_user_msg || j?.error?.message || String(r.status), payload: ev, attempts: e.attempts + 1, status: e.attempts + 1 >= 5 ? 'erro' : 'pendente' }).eq('id', e.id); out.erros++ }
  }
  return out
}

// gastos por anúncio/dia (últimos 30 dias)
async function gastos() {
  const m = await cfg('meta'); if (!m.ad_account_id || !m.token) return { aviso: 'Configure a conta de anúncios e o token da Meta.' }
  const act = String(m.ad_account_id).replace(/^act_/, '')
  let url: string | null = `${G}/act_${act}/insights?level=ad&time_increment=1&date_preset=last_30d&limit=500&fields=campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks&access_token=${encodeURIComponent(m.token)}`
  let n = 0
  while (url) {
    const r = await fetch(url); const j: any = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j?.error?.message || String(r.status), salvos: n }
    const rows = (j.data || []).map((x: any) => ({ date: x.date_start, platform: 'meta', ad_id: x.ad_id, campaign_id: x.campaign_id, campaign_name: x.campaign_name, adset_id: x.adset_id, adset_name: x.adset_name, ad_name: x.ad_name, spend: Number(x.spend || 0), impressions: Number(x.impressions || 0), clicks: Number(x.clicks || 0) }))
    if (rows.length) { await admin.from('ad_spend').upsert(rows); n += rows.length }
    url = j.paging?.next || null
  }
  // completa nomes de campanha/anúncio nos leads que vieram de anúncio
  const { data: ads } = await admin.from('ad_spend').select('ad_id,campaign_name,adset_name,ad_name').order('date', { ascending: false }).limit(5000)
  const map = new Map<string, any>(); for (const a of ads || []) if (!map.has(a.ad_id)) map.set(a.ad_id, a)
  const { data: ls } = await admin.from('leads').select('id,ad_id').not('ad_id', 'is', null).is('ad_name', null).limit(1000)
  for (const l of ls || []) { const a = map.get(l.ad_id); if (a) await admin.from('leads').update({ campaign_name: a.campaign_name, adset_name: a.adset_name, ad_name: a.ad_name }).eq('id', l.id) }
  return { salvos: n }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const u = new URL(req.url); const parts = u.pathname.split('/').filter(Boolean); const i = parts.indexOf('norttrack'); const rest = parts.slice(i + 1)
  const base = `${Deno.env.get('SUPABASE_URL')}/functions/v1/norttrack`
  if (req.method === 'GET' && rest[0] === 'l' && rest[1]) return clique(req, rest[1], u)
  if (req.method === 'GET' && rest[0] === 's.js') return new Response(script(base), { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' } })
  if (req.method !== 'POST') return new Response('NortTrack', { status: 200 })
  // autorização: rotina agendada (x-cron) ou usuário da agência
  const cron = req.headers.get('x-cron'); let ok = false
  if (cron) ok = cron === (await cfg('cron')).secret
  else { const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } }); ok = !!(await db.rpc('is_agencia')).data }
  if (!ok) return json({ error: 'Acesso não autorizado.' }, 401)
  const { action } = await req.json().catch(() => ({}))
  if (action === 'enviar') return json(await enviar())
  if (action === 'gastos') return json(await gastos())
  if (action === 'tudo') return json({ conversoes: await enviar(), gastos: await gastos() })
  return json({ error: 'Ação inválida.' }, 400)
})
