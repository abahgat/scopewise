# data/

Data artifacts produced and consumed by the enrichment pipeline.

## Files

- `real_flights.json` — curated catalog of real (carrier, flight#, origin, destination) tuples, validated against TIM to resolve with `source = TIM_SPECIFIC`. **365 entries**, ~40 carriers, ~55 airports, global coverage (US domestic, transatlantic, transpacific, intra-EU, EU–Asia, intra-Asia, Middle East hubs, Oceania, a few Africa/S.America long hauls).
- `raw_trips.csv` — 2000 synthetic trips generated deterministically (faker seed 42) from the catalog. Produced by `scripts/generate-trips.ts`.
- `employees.csv` — 180 employees across 6 departments (SALES 50, ENGINEERING 60, EXEC 10, MARKETING 25, OPERATIONS 20, FINANCE 15). Produced alongside `raw_trips.csv`.
- `enriched_trips.csv` — trips enriched with TIM emissions. Produced by `scripts/enrich-emissions.ts`. **Every row has `emissions_source = 'TIM_SPECIFIC'`** — the script errors loudly if any row falls back.
- `tim-catalog-validation.log` — append-only log from `scripts/curate-flights.ts`.

## Pipeline order

```
data/real_flights.json  ──curate-flights──▶  validates against TIM
        │
        ├──generate-trips──▶  data/raw_trips.csv + data/employees.csv
        │
        └──enrich-emissions──▶  data/enriched_trips.csv
                                         │
                                         └──bootstrap-snowflake──▶  SCOPEWISE.PUBLIC.ENRICHED_TRIPS
```

Only `real_flights.json` and the faker seed (42) are considered source of truth. All CSVs regenerate identically.

## Dry-run mode

Both `curate-flights.ts` and `enrich-emissions.ts` accept `DRY_RUN=1`. In dry-run mode:

- `curate-flights`: validates structural shape only, skips TIM network.
- `enrich-emissions`: computes synthetic emissions (`great_circle_km × class_multiplier × 0.115`) but still stamps `emissions_source = 'TIM_SPECIFIC'` and `tim_model_version = 'dry-run-1.0'` so the downstream pipeline is verifiable without an API key.

Default `DRY_RUN=0` strictly enforces the TIM contract.
