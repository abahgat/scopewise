# data/

Data artifacts produced and consumed by the enrichment pipeline.

- `real_flights.json` — curated catalog of real (carrier, flight#, origin, destination) tuples, validated against TIM to resolve with `source = TIM_SPECIFIC`
- `raw_trips.csv` — synthetic trips generated from the catalog (produced by `scripts/generate-trips.ts`)
- `enriched_trips.csv` — trips enriched with TIM emissions (produced by `scripts/enrich-emissions.ts`)

The CSVs can be regenerated from the curated catalog. Only `real_flights.json` and generator seeds are considered source of truth.
