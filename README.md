# Sistema MC Advogados

ERP + CRM do escritório: atendimento WhatsApp (API oficial), funil de leads, conversões para Meta/Google, assistente jurídico com IA, clientes, processos, agenda, contratos, financeiro, notas fiscais, relatórios e equipe.

- Front: React + Vite (estático na Vercel).
- Banco: Supabase (projeto SISTEMA), RLS em todas as tabelas; só membros ativos acessam.
- Primeiro cadastro vira administrador; os demais são liberados em Configurações → Equipe.

## Segredos (Supabase → Edge Functions → Secrets)
- `ANTHROPIC_API_KEY` — assistente jurídico IA (opcional `AI_MODEL`).
- `WA_TOKEN`, `WA_PHONE_ID`, `WA_VERIFY_TOKEN`, `WA_APP_SECRET` — WhatsApp Cloud API. Webhook: `https://ymoxgnveeziyeeazxqdp.supabase.co/functions/v1/whatsapp`.
