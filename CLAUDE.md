# ScopeWise — contributor notes for AI agents

This is a weekend-scoped greenfield build for a DEV.to challenge. Three workstreams (data, backend, frontend) run in parallel after Phase 0 seeds the shared contract.

## The contract — do not change

`src/lib/types.ts` is the frozen contract between workstreams. Add new fields only if absolutely required, and surface the change explicitly. `src/lib/mocks/trips-fixture.json` is the fixture every workstream can develop against until Snowflake is populated.

## Workstream boundaries

- **Agent A (data & enrichment):** `data/`, `scripts/`, `sql/` only. Outputs a populated `ENRICHED_TRIPS` table with `emissions_source = 'TIM_SPECIFIC'` on every row — no fallbacks.
- **Agent B (backend):** `src/lib/snowflake.ts`, `src/lib/ai/*`, `src/app/api/**` only. Must support a `USE_MOCK_DATA=1` env flag that serves from the fixture without needing Snowflake.
- **Agent C (frontend):** `src/app/page.tsx`, `src/components/**` only. Must render fully against the fixture without needing live API.

## Hard requirements

- Every emissions number must come from `computeScope3FlightEmissions` with `source: "TIM_SPECIFIC"`. If a row falls back, fail loudly.
- The chat endpoint's `run_sql` tool must reject any query containing `INSERT|UPDATE|DELETE|DROP|ALTER|CREATE`.
- Do not commit secrets. `.env.example` is the template.

## Stack

Next.js 16 App Router + TypeScript + Tailwind v4 + Tremor + Recharts · Vercel AI SDK + `@ai-sdk/google` (Gemini 2.0 Flash) · snowflake-sdk · Google TIM API (REST) for bulk, TIM MCP as an agent tool for runtime lookups.
