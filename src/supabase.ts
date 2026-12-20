import { createClient } from '@supabase/supabase-js'
// Chave pública (publishable): segura no navegador; o acesso aos dados é protegido por RLS.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ymoxgnveeziyeeazxqdp.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_Kl6iX5UozT7vAjQVR7Y45w_ihAzfnNQ'
export const sb = createClient(url, key)
export const FN_URL = url + '/functions/v1'
