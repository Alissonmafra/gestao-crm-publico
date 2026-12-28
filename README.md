# Gestão — CRM de agência (cópia pública)

Este repositório é uma cópia **anonimizada e para fins de demonstração/código aberto** de um
CRM interno de agência, usado no dia a dia para gerenciar clientes, equipe, tarefas,
funil comercial, campanhas de WhatsApp e reuniões com Google Meet automático.

Domínios, e-mails, IPs, chaves e nomes de clientes reais foram trocados por valores
genéricos antes da publicação. Alguns diretórios (planos de desenvolvimento antigos,
screenshots e fixtures da Central de Ajuda, um arquivo de importação de clientes) foram
removidos inteiros por cautela, mesmo quando já passavam por um processo de anonimização.

## Stack

- Frontend: React + Vite + TypeScript + shadcn/ui + Tailwind
- Backend: Supabase (Postgres + Edge Functions em Deno) self-hosted
- Integrações: Google Calendar/Meet (delegação de domínio), WhatsApp (Evolution API),
  e-mail transacional

## Rodando localmente

1. `npm install`
2. Copie `.env.example` para `.env` e preencha com os dados do **seu** projeto Supabase.
3. `npm run dev`

Este repositório não inclui dados de clientes nem credenciais — é só o código.
