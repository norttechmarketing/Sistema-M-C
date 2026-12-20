import { createClient } from '@supabase/supabase-js'
// Chave pública (publishable): segura no navegador; o acesso aos dados é protegido por RLS.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ymoxgnveeziyeeazxqdp.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_Kl6iX5UozT7vAjQVR7Y45w_ihAzfnNQ'
export const sb = createClient(url, key)
export const FN_URL = url + '/functions/v1'
export async function callFn(name: string, body: any): Promise<any> {
  const { data: s } = await sb.auth.getSession()
  const r = await fetch(FN_URL + '/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session?.access_token }, body: JSON.stringify(body) }).catch(() => null)
  const j = r ? await r.json().catch(() => ({})) : {}
  if (!r || !r.ok) throw new Error(j.error || 'Falha de conexão com o servidor.')
  return j
}
// quem vê cada tela
export const ACCESS: Record<string, string[]> = {
  admin: ['dash', 'chat', 'funil', 'ia_an', 'conv', 'ia', 'clientes', 'processos', 'agenda', 'reun', 'contratos', 'fin', 'nf', 'rel', 'cfg'],
  advogado: ['dash', 'chat', 'funil', 'ia_an', 'conv', 'ia', 'clientes', 'processos', 'agenda', 'reun', 'contratos', 'rel', 'cfg'],
  atendente: ['dash', 'chat', 'funil', 'ia_an', 'clientes', 'agenda', 'reun', 'cfg'],
  financeiro: ['dash', 'clientes', 'contratos', 'fin', 'nf', 'rel', 'cfg'],
}
export const can = (role: string, page: string) => (ACCESS[role] || []).includes(page)
