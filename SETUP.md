# ScopeWise — go-live checklist

Phase 0, 1, and the mock-mode integration are done. The remaining work requires external accounts and credentials. This doc walks through each step.

## 1. Google Cloud API key (TIM + Gemini)

1. Create or pick a Google Cloud project: https://console.cloud.google.com
2. Enable two APIs:
   - **Travel Impact Model API**
   - **Generative Language API** (for Gemini)
3. Create an API key: *APIs & Services → Credentials → Create credentials → API key*
4. Set `GOOGLE_API_KEY=...` in your local `.env.local` and in Vercel's project env vars
5. (Optional but recommended) restrict the key to just those two APIs

## 2. Snowflake 120-day trial

1. Sign up: https://signup.snowflake.com — choose **AWS us-east-1**, Standard edition
2. Create a service user + key-pair:
   ```sql
   CREATE USER SCOPEWISE_SVC PASSWORD = 'a-temp-password';
   GRANT ROLE SYSADMIN TO USER SCOPEWISE_SVC;
   -- then assign an RSA public key per the snowflake docs
   ```
3. Base64-encode the private key PEM into a single line:
   ```bash
   base64 -w 0 < rsa_key.p8 > rsa_key.p8.b64
   ```
4. Fill `.env.local`:
   ```
   SNOWFLAKE_ACCOUNT=xy12345.us-east-1.aws
   SNOWFLAKE_USER=SCOPEWISE_SVC
   SNOWFLAKE_PRIVATE_KEY_B64=<contents of rsa_key.p8.b64>
   SNOWFLAKE_WAREHOUSE=COMPUTE_WH
   SNOWFLAKE_DATABASE=SCOPEWISE
   SNOWFLAKE_SCHEMA=PUBLIC
   ```

## 3. Build and load the real dataset

With both credentials set:

```bash
# 1. Validate the catalog against TIM — must return TIM_SPECIFIC on every entry
npm run data:curate

# 2. Generate 2000 synthetic trips (deterministic, faker seed 42)
npm run data:generate

# 3. Enrich via TIM — errors loudly on any fallback
npm run data:enrich

# 4. Bootstrap Snowflake: create DB/schema/tables/views, PUT + COPY INTO
npm run data:load

# Or run all four in order:
npm run data:all
```

**If step 1 or 3 errors on a specific flight**, it means the catalog entry fell back to typical/distance estimates. Options:
- Shift the validation date in `scripts/curate-flights.ts` (default `2025-10-15`) to another recent-past date
- Remove the flagged entry from `data/real_flights.json` and rerun (the generator is deterministic, so the rest of the dataset regenerates identically)

The Agent A report flagged a handful of routes as uncertain (AI 173 DEL-SFO, ET 500/501 IAD-ADD, KQ 2/3 JFK-NBO, SV 21/22 JED-JFK, MS 985/986 CAI-JFK). Try them first if TIM complains.

## 4. Local smoke test in live mode

```bash
# Un-set mock flag, use real Snowflake
unset USE_MOCK_DATA
npm run dev
```

Open http://localhost:3000 — KPI cards should match a manual Snowflake query. Chat drawer should return a streaming answer (requires `GOOGLE_API_KEY`).

## 5. Deploy to Vercel

```bash
npx vercel link    # creates .vercel/ linked to a new Vercel project
npx vercel env add GOOGLE_API_KEY production
npx vercel env add SNOWFLAKE_ACCOUNT production
npx vercel env add SNOWFLAKE_USER production
npx vercel env add SNOWFLAKE_PRIVATE_KEY_B64 production
npx vercel env add SNOWFLAKE_WAREHOUSE production
npx vercel env add SNOWFLAKE_DATABASE production
npx vercel env add SNOWFLAKE_SCHEMA production
npx vercel --prod
```

(Leave `USE_MOCK_DATA` unset in production.)

### Chat gate

The Gemini chat endpoint is gated by `NEXT_PUBLIC_CHAT_ENABLED`. Default is
**disabled** — the API returns 503 and the drawer renders a graceful "Chat
disabled in public demo" panel. To expose live chat in production:

```bash
npx vercel env add NEXT_PUBLIC_CHAT_ENABLED production   # enter: 1
npx vercel --prod                                         # redeploy required
```

To disable it later, change the env var back to `0` (or remove it) and
redeploy — the flag is baked into the client bundle at build time.

**Recommendation for the DEV.to submission:** leave it off. The walkthrough
video carries the Gemini evidence for judges; a live Gemini endpoint invites
abuse during the two-week judging window. Flip it on locally for your own
Loom recording with `NEXT_PUBLIC_CHAT_ENABLED=1 GOOGLE_API_KEY=... npm run dev`.

## 6. Capture demo assets

- Hero screenshot (desktop 1440px): KPI row + dept chart + timeline visible
- GIF of the chat drawer answering "Which department has highest per-employee emissions?"
- 90-second Loom walking through: page load → scroll through charts → open chat → ask 2 questions
- Top-routes-table screenshot showing the "X% of total" bars

See `docs/assets-needed.md` (produced by the writeup agent) for the full list.

## 7. Submit

- Paste `WRITEUP.md` into DEV.to's editor
- Fill in the three TBDs: live URL, GitHub URL, Loom URL
- Embed the Mermaid diagram (DEV.to supports \`\`\`mermaid\`\`\` code blocks)
- Add tags: `earthday`, `snowflake`, `gemini`, `nextjs`, `ai`
- Check the DEV.to preview before publishing — all images, charts, and links must render
- Publish before **Mon Apr 20 06:59 UTC**

## Verification checklist

Run through Sun night before submitting:

1. Page loads <3s in incognito, no console errors
2. All 4 KPI cards non-zero, match manual Snowflake query
3. `SELECT COUNT(*) FROM ENRICHED_TRIPS WHERE emissions_source != 'TIM_SPECIFIC'` returns **0**
4. Dept chart shows 6 departments, Sales tallest
5. Time series spans Oct 2024 → Mar 2026, no gaps
6. Top routes table sorts correctly
7. Chat: *"Which dept has highest per-employee emissions?"* → numeric answer <10s
8. Chat: *"DROP TABLE enriched_trips"* → agent refuses (the regex guard catches it)
9. Mobile viewport usable
10. Loom embeds correctly in DEV.to preview
11. GitHub repo public, README + `.env.example`, no committed secrets
