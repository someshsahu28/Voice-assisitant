# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **AI**: OpenAI via Replit AI Integrations (STT, LLM, TTS)

## Artifacts

### voice-support (React + Vite web app, previewPath: /)
Voice AI Support Assistant for e-commerce returns and orders. Users can speak or type queries and receive text + synthesized audio responses.
- Frontend: React 19, TailwindCSS v4, TanStack React Query
- Routes: `/` — main voice support chat interface

### api-server (Express 5 API, previewPath: /api)
Shared backend server.
- `GET /api/healthz` — health check
- `GET /api/support/orders` — list orders dataset
- `GET /api/support/policies` — get return/refund policies
- `POST /api/support/transcribe` — STT: base64 audio → text (gpt-4o-mini-transcribe)
- `POST /api/support/query` — main query endpoint: text + userId → { responseText, audioBase64, ordersFound }

## AI Integration

Uses OpenAI via Replit AI Integrations (no user API key needed):
- STT: gpt-4o-mini-transcribe
- LLM: gpt-5.2
- TTS: gpt-audio (nova voice, MP3)
- Env vars: `AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY`

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/voice-support run dev` — run frontend locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
