# ScopeWise

Agentic Scope 3 Category 6 (business travel) flight emissions dashboard. Synthetic trips, real numbers — every emissions figure comes from Google's [Travel Impact Model API](https://developers.google.com/travel/impact-model) via its `computeScope3FlightEmissions` endpoint, enforced to return `TIM_SPECIFIC` at dataset build time.

Built for the [DEV.to Weekend Challenge: Earth Day Edition](https://dev.to/challenges/weekend-2026-04-16).

## Stack

- **Next.js 16 + TypeScript** on Vercel
- **Snowflake** as the warehouse for trip and emissions data
- **Google Gemini 2.0 Flash** via Vercel AI SDK for the conversational analyst
- **Google TIM API** for specific-flight emissions (no fallbacks accepted)

## Getting started

```bash
# 1. Install deps
npm install

# 2. Copy env and fill in credentials
cp .env.example .env.local

# 3. Build the dataset (validates catalog → generates trips → enriches via TIM → loads into Snowflake)
npm run data:all

# 4. Start the dashboard
npm run dev
```

See `.env.example` for the required credentials.

## Architecture

```
data/real_flights.json  (curated, TIM-validated)
       ↓
scripts/generate-trips.ts  →  data/raw_trips.csv
       ↓
scripts/enrich-emissions.ts  →  data/enriched_trips.csv  (asserts source = TIM_SPECIFIC)
       ↓
Snowflake: ENRICHED_TRIPS + V_* views
       ↓                          ↓
  Next.js API routes        Gemini chat endpoint
       ↓                          ↓
  Tremor dashboard         Ask-ScopeWise drawer
```

## Scripts

- `npm run data:curate` — validate `real_flights.json` against TIM
- `npm run data:generate` — produce 2000 synthetic trips
- `npm run data:enrich` — call TIM for every trip; error if any row falls back
- `npm run data:load` — bootstrap Snowflake schema + load CSVs
- `npm run eval:chat` — run ~10 canned questions against the chat endpoint

## License

MIT.
