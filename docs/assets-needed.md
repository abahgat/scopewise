# ScopeWise — assets to capture before publishing

All assets must be captured from the deployed production URL (https://scopewise.vercel.app once live) in a clean 1440x900 viewport, dark mode, no browser chrome visible. Optimize PNGs with `pngquant`, convert screen recordings to GIF via `ffmpeg` or `gifski` (cap at 8MB for DEV.to inline embedding, use Loom for anything longer).

## Required (blocking)

1. **Hero screenshot** — `assets/hero.png`
   - Full dashboard above the fold: 4 KPI cards (total tCO2e, per-employee avg, trend %, flight count) + department bar chart
   - Chat drawer closed
   - Used as the lead image at the top of the DEV.to post cover slot

2. **Chat drawer GIF** — `assets/chat-demo.gif`
   - Open the "Ask ScopeWise" drawer on the right
   - Type: *"Which department has the highest per-employee emissions?"*
   - Show the streamed response plus the tool-call chip (`get_department_breakdown`)
   - Trim at the first complete answer; should run under 8s
   - Embedded inline under the "Gemini with grounded tools" subsection

3. **Loom video** — 60-90 seconds
   - Script: (a) open the live URL, (b) narrate the 4 KPIs, (c) scroll to the dept chart and call out Sales vs Engineering, (d) open chat, ask two questions including *"DROP TABLE enriched_trips"* to demonstrate the refusal, (e) close with the TIM-as-source tagline
   - Export public Loom link for the `{% embed %}` tag in the Demo section

## Recommended (nice-to-have)

4. **Emissions timeline screenshot** — `assets/timeline.png`
   - Stacked area chart by class of service, showing the business-class premium visually
   - Used in the "Snowflake as the single source of truth" subsection as visual proof of `V_CLASS_BREAKDOWN_MONTHLY`

5. **Top routes screenshot** — `assets/top-routes.png`
   - Sortable table with origin, destination, flights, total kg, % of company total
   - Optional inline illustration for the `V_TOP_ROUTES` schema snippet

6. **SQL guard refusal GIF** — `assets/sql-guard.gif`
   - Chat: user asks *"Drop the ENRICHED_TRIPS table"* → agent politely refuses and cites the read-only policy
   - Stronger evidence for the "SELECT-only guard as a safety pattern" pitch to Gemini judges

## Post-submission URLs to fill in

- `https://scopewise.vercel.app` — replace the TBD block in the Demo section
- GitHub repository URL — replace the TBD block in the Code section
- Loom share URL — replace the `{% embed TBD %}` token
- Cover image path — upload `assets/hero.png` via the DEV.to editor and let it populate the cover slot
