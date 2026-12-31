# Upstream — Gestão de Fila de Descarga • Usina Buriti (Pedra Agroindustrial S/A)

Aplicativo web e mobile (PWA) para controle de fila de descarga, fila da análise (1 a 5 análises), coleta dinâmica de tempo de descarga e dashboards em tempo real por frota e por frente de colheita.

## Stack
- **Linguagem:** TypeScript
- **Framework:** Next.js (App Router)
- **UI:** React, Tailwind CSS v4 e componentes estilo shadcn/ui (`src/components/ui`)
- **Banco de Dados & Realtime:** Supabase (PostgreSQL + Realtime)
- **Autenticação:** Supabase Auth (com fallback automático para modo local enquanto `.env.local` não for configurado)

## Como rodar localmente

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`.

## Como conectar ao Supabase

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. Abra o **SQL Editor** no Supabase e execute o arquivo `supabase/schema.sql`.
3. Copie `.env.example` para `.env.local` e preencha:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Reinicie `npm run dev`. O aplicativo detecta as variáveis automaticamente e ativa **Supabase Auth + PostgreSQL + Realtime**.

## Perfis de Acesso
- **Motorista:** cria conta (login/senha + frota + turno), registra chegadas/pesos, opera fila do pátio, baia de descarga e fila da análise.
- **Proprietário:** PIN padrão `0793` + confirmação por e-mail; acesso exclusivo ao histórico de peso (24h, semanal e mensal), descarga ao vivo e dashboard por frota.
- **Gerência (Gestão):** PIN padrão `2025`; visão executiva da usina, indicador de caminhões na fila da análise, produtividade por frente de colheita e gestão de motoristas.
