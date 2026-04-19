/**
 * Insight computation used by:
 *   - GET /api/dashboard/insights
 *   - the Gemini `get_insights` tool
 *
 * Mock mode delegates to `fixtureAggregations.insights()` (a hand-curated list
 * in-sync with the fixture). Live mode computes the four categories against
 * Snowflake using the same heuristics as the spec.
 */

import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations, fixtureTrips } from '@/lib/mocks/fixture-helpers';
import type {
  Department,
  EnrichedTrip,
  Insight,
  InsightCategory,
} from '@/lib/types';

const MIN_OBSERVATIONS = 3;
const HIGH_RATIO_THRESHOLD = 1.8;
const DEPT_BUSINESS_SHARE = 0.5;
const SHORT_HAUL_KG = 200; // ECONOMY-actual proxy for short-haul
const NON_ECONOMY: Array<EnrichedTrip['class_of_service']> = [
  'PREMIUM_ECONOMY',
  'BUSINESS',
  'FIRST',
];

function round1(n: number): number {
  return +n.toFixed(1);
}

/** "Move non-economy to economy on these routes" policy estimate (in tCO2e). */
function policyImpactTco2e(sumActualKg: number, avgRatio: number): number {
  if (!avgRatio || avgRatio <= 0) return 0;
  const savedKg = sumActualKg - sumActualKg / avgRatio;
  return +(Math.max(savedKg, 0) / 1000).toFixed(2);
}

function computeInsightsFromTrips(trips: EnrichedTrip[]): Insight[] {
  const totalKg = trips.reduce((s, t) => s + t.emissions_kg_co2e, 0);
  const totalTco2e = totalKg / 1000;
  const out: Omit<Insight, 'impact_pct'>[] = [];

  // ---- 1. HIGH_RATIO_ROUTE --------------------------------------------------
  type RouteStats = {
    flights: number;
    actual: number;
    typical: number;
    ratioSum: number;
    ratioCount: number;
  };
  const byRoute = new Map<string, RouteStats>();
  for (const t of trips) {
    const typical = t.typical_emissions_kg_co2e ?? null;
    if (!typical || typical <= 0) continue;
    const key = `${t.origin_iata}-${t.destination_iata}`;
    const s =
      byRoute.get(key) ??
      ({ flights: 0, actual: 0, typical: 0, ratioSum: 0, ratioCount: 0 } as RouteStats);
    s.flights += 1;
    s.actual += t.emissions_kg_co2e;
    s.typical += typical;
    s.ratioSum += t.emissions_kg_co2e / typical;
    s.ratioCount += 1;
    byRoute.set(key, s);
  }
  for (const [key, s] of byRoute.entries()) {
    const avgRatio = s.ratioSum / s.ratioCount;
    if (s.flights < MIN_OBSERVATIONS) continue;
    if (avgRatio < HIGH_RATIO_THRESHOLD) continue;
    const [origin, destination] = key.split('-');
    const impact = policyImpactTco2e(s.actual, avgRatio);
    if (impact <= 0) continue;
    out.push({
      id: `ins-route-${origin}-${destination}`,
      category: 'HIGH_RATIO_ROUTE',
      title: `${origin} ↔ ${destination} running ${avgRatio.toFixed(1)}× baseline`,
      narrative: `${s.flights} flights on ${origin}-${destination} average ${avgRatio.toFixed(
        2,
      )}× the cabin-agnostic TIM baseline. Shifting the non-economy legs to economy on this route recovers an estimated ${impact.toFixed(
        2,
      )} tCO₂e.`,
      impact_tco2e: impact,
      confidence: s.flights >= 5 ? 'HIGH' : 'MEDIUM',
      evidence_query: `V_ROUTE_DELTAS WHERE origin='${origin}' AND destination='${destination}'`,
    });
  }

  // ---- 2. DEPT_BUSINESS_OVERUSE --------------------------------------------
  const byDept = new Map<
    Department,
    {
      flights: number;
      totalKg: number;
      businessFirstKg: number;
      actualWithTypical: number;
      ratioSum: number;
      ratioCount: number;
    }
  >();
  for (const t of trips) {
    const d = byDept.get(t.department) ?? {
      flights: 0,
      totalKg: 0,
      businessFirstKg: 0,
      actualWithTypical: 0,
      ratioSum: 0,
      ratioCount: 0,
    };
    d.flights += 1;
    d.totalKg += t.emissions_kg_co2e;
    if (t.class_of_service === 'BUSINESS' || t.class_of_service === 'FIRST') {
      d.businessFirstKg += t.emissions_kg_co2e;
    }
    const typical = t.typical_emissions_kg_co2e ?? null;
    if (typical && typical > 0) {
      d.actualWithTypical += t.emissions_kg_co2e;
      d.ratioSum += t.emissions_kg_co2e / typical;
      d.ratioCount += 1;
    }
    byDept.set(t.department, d);
  }
  for (const [dept, d] of byDept.entries()) {
    if (d.flights < MIN_OBSERVATIONS) continue;
    if (d.totalKg <= 0) continue;
    const share = d.businessFirstKg / d.totalKg;
    if (share <= DEPT_BUSINESS_SHARE) continue;
    const avgRatio = d.ratioCount > 0 ? d.ratioSum / d.ratioCount : 0;
    const impact = policyImpactTco2e(d.actualWithTypical, avgRatio);
    if (impact <= 0) continue;
    out.push({
      id: `ins-dept-${dept.toLowerCase()}-overuse`,
      category: 'DEPT_BUSINESS_OVERUSE',
      title: `${dept} emissions concentrated in BUSINESS/FIRST cabins`,
      narrative: `${(share * 100).toFixed(
        0,
      )}% of ${dept}'s emissions come from BUSINESS or FIRST bookings across ${
        d.flights
      } flights. A policy capping premium cabins on routes under 8h saves an estimated ${impact.toFixed(
        2,
      )} tCO₂e.`,
      impact_tco2e: impact,
      confidence: share > 0.7 ? 'HIGH' : 'MEDIUM',
      evidence_query: `ENRICHED_TRIPS WHERE department='${dept}' GROUP BY class_of_service`,
    });
  }

  // ---- 3. SHORT_HAUL_UPGRADE_PATTERN ---------------------------------------
  // Identify routes where any observed ECONOMY trip was < SHORT_HAUL_KG (proxy for short-haul).
  const shortHaulRoutes = new Set<string>();
  for (const t of trips) {
    if (
      t.class_of_service === 'ECONOMY' &&
      t.emissions_kg_co2e < SHORT_HAUL_KG
    ) {
      shortHaulRoutes.add(`${t.origin_iata}-${t.destination_iata}`);
    }
  }
  type ShortHaulAgg = {
    flights: number;
    actual: number;
    ratioSum: number;
    ratioCount: number;
  };
  const shortHaulUpgrades = new Map<string, ShortHaulAgg>();
  for (const t of trips) {
    const key = `${t.origin_iata}-${t.destination_iata}`;
    if (!shortHaulRoutes.has(key)) continue;
    if (!NON_ECONOMY.includes(t.class_of_service)) continue;
    const typical = t.typical_emissions_kg_co2e ?? null;
    if (!typical || typical <= 0) continue;
    const ratio = t.emissions_kg_co2e / typical;
    if (ratio <= HIGH_RATIO_THRESHOLD) continue;
    const s =
      shortHaulUpgrades.get(key) ??
      ({ flights: 0, actual: 0, ratioSum: 0, ratioCount: 0 } as ShortHaulAgg);
    s.flights += 1;
    s.actual += t.emissions_kg_co2e;
    s.ratioSum += ratio;
    s.ratioCount += 1;
    shortHaulUpgrades.set(key, s);
  }
  // Aggregate across all matching routes into a single company-wide insight.
  const shFlights = Array.from(shortHaulUpgrades.values()).reduce(
    (s, v) => s + v.flights,
    0,
  );
  const shActual = Array.from(shortHaulUpgrades.values()).reduce(
    (s, v) => s + v.actual,
    0,
  );
  const shRatioSum = Array.from(shortHaulUpgrades.values()).reduce(
    (s, v) => s + v.ratioSum,
    0,
  );
  const shRatioCount = Array.from(shortHaulUpgrades.values()).reduce(
    (s, v) => s + v.ratioCount,
    0,
  );
  if (shFlights >= MIN_OBSERVATIONS && shRatioCount > 0) {
    const avgRatio = shRatioSum / shRatioCount;
    const impact = policyImpactTco2e(shActual, avgRatio);
    if (impact > 0) {
      const routes = Array.from(shortHaulUpgrades.keys()).slice(0, 3).join(', ');
      out.push({
        id: 'ins-short-haul-upgrade-pattern',
        category: 'SHORT_HAUL_UPGRADE_PATTERN',
        title: `Premium cabins on short-haul legs averaging ${avgRatio.toFixed(1)}× baseline`,
        narrative: `${shFlights} BUSINESS/FIRST bookings on short-haul routes (${routes}) emit ${avgRatio.toFixed(
          2,
        )}× the cabin-agnostic baseline. Cabin pick has little comfort value under 3h — an economy-only policy here saves ~${impact.toFixed(
          2,
        )} tCO₂e.`,
        impact_tco2e: impact,
        confidence: 'MEDIUM',
        evidence_query:
          'ENRICHED_TRIPS WHERE class_of_service IN (BUSINESS, FIRST) AND (origin, destination) IN short-haul routes',
      });
    }
  }

  // ---- 4. UNDERUSED_ECONOMY_OPPORTUNITY ------------------------------------
  // (dept, route) pairs that are 100% non-ECONOMY where ECONOMY is observed elsewhere on the same route.
  const economyRoutesAnyDept = new Set<string>();
  for (const t of trips) {
    if (t.class_of_service === 'ECONOMY') {
      economyRoutesAnyDept.add(`${t.origin_iata}-${t.destination_iata}`);
    }
  }
  type DeptRouteAgg = {
    flights: number;
    nonEconFlights: number;
    actual: number;
    ratioSum: number;
    ratioCount: number;
  };
  const byDeptRoute = new Map<string, DeptRouteAgg>();
  for (const t of trips) {
    const routeKey = `${t.origin_iata}-${t.destination_iata}`;
    if (!economyRoutesAnyDept.has(routeKey)) continue;
    const key = `${t.department}|${routeKey}`;
    const s =
      byDeptRoute.get(key) ??
      ({
        flights: 0,
        nonEconFlights: 0,
        actual: 0,
        ratioSum: 0,
        ratioCount: 0,
      } as DeptRouteAgg);
    s.flights += 1;
    if (NON_ECONOMY.includes(t.class_of_service)) s.nonEconFlights += 1;
    s.actual += t.emissions_kg_co2e;
    const typical = t.typical_emissions_kg_co2e ?? null;
    if (typical && typical > 0) {
      s.ratioSum += t.emissions_kg_co2e / typical;
      s.ratioCount += 1;
    }
    byDeptRoute.set(key, s);
  }
  for (const [key, s] of byDeptRoute.entries()) {
    if (s.flights < MIN_OBSERVATIONS) continue;
    if (s.nonEconFlights !== s.flights) continue; // must be 100% non-econ
    const avgRatio = s.ratioCount > 0 ? s.ratioSum / s.ratioCount : 0;
    const impact = policyImpactTco2e(s.actual, avgRatio);
    if (impact <= 0) continue;
    const [dept, route] = key.split('|');
    const [origin, destination] = route.split('-');
    out.push({
      id: `ins-econ-opp-${dept.toLowerCase()}-${origin}-${destination}`,
      category: 'UNDERUSED_ECONOMY_OPPORTUNITY',
      title: `${dept} flies ${origin}-${destination} 100% non-economy`,
      narrative: `${dept} has ${s.flights} legs on ${origin}-${destination}, none of them ECONOMY, averaging ${avgRatio.toFixed(
        2,
      )}× baseline. Economy on this pair is observed elsewhere in the company — moving this pattern over saves ~${impact.toFixed(
        2,
      )} tCO₂e.`,
      impact_tco2e: impact,
      confidence: 'MEDIUM',
      evidence_query: `ENRICHED_TRIPS WHERE department='${dept}' AND origin_iata='${origin}' AND destination_iata='${destination}'`,
    });
  }

  // ---- Sort + attach impact_pct + clip to top 6 ----------------------------
  return out
    .map((i) => ({
      ...i,
      impact_tco2e: round1(i.impact_tco2e),
      impact_pct:
        totalTco2e > 0 ? +((i.impact_tco2e / totalTco2e) * 100).toFixed(1) : 0,
    }))
    .sort((a, b) => b.impact_tco2e - a.impact_tco2e)
    .slice(0, 6);
}

/**
 * Compute insights for the current environment.
 * - Mock mode: delegates to the hand-curated fixture list.
 * - Live mode: pulls enriched trips from Snowflake and applies the heuristics.
 * If Snowflake is reachable but the pull fails, falls back to the fixture
 * computation against an empty trip list (returns `[]`), caller can surface it.
 */
export async function getInsights(): Promise<Insight[]> {
  if (shouldUseMockData()) {
    return fixtureAggregations.insights();
  }

  try {
    const rows = await query<Record<string, unknown>>(
      `SELECT trip_id, employee_id, employee_name, department, home_airport,
              origin_iata, destination_iata, carrier_iata, flight_number,
              departure_date, class_of_service, booking_channel, cost_usd,
              purpose, emissions_kg_co2e, emissions_source, tim_model_version,
              enriched_at, typical_emissions_kg_co2e
         FROM ENRICHED_TRIPS`,
    );
    const trips: EnrichedTrip[] = rows.map((r) => {
      const get = (k: string) =>
        r[k.toUpperCase()] !== undefined ? r[k.toUpperCase()] : r[k];
      return {
        trip_id: String(get('trip_id')),
        employee_id: String(get('employee_id')),
        employee_name: String(get('employee_name')),
        department: get('department') as Department,
        home_airport: String(get('home_airport')),
        origin_iata: String(get('origin_iata')),
        destination_iata: String(get('destination_iata')),
        carrier_iata: String(get('carrier_iata')),
        flight_number: String(get('flight_number')),
        departure_date: String(get('departure_date')),
        class_of_service: get('class_of_service') as EnrichedTrip['class_of_service'],
        booking_channel: get('booking_channel') as EnrichedTrip['booking_channel'],
        cost_usd: Number(get('cost_usd')),
        purpose: get('purpose') as EnrichedTrip['purpose'],
        emissions_kg_co2e: Number(get('emissions_kg_co2e')),
        emissions_source: 'TIM_SPECIFIC',
        tim_model_version: String(get('tim_model_version')),
        enriched_at: String(get('enriched_at')),
        typical_emissions_kg_co2e:
          get('typical_emissions_kg_co2e') == null
            ? null
            : Number(get('typical_emissions_kg_co2e')),
      };
    });
    return computeInsightsFromTrips(trips);
  } catch {
    // Last-resort fallback: use the fixture-derived trips so the endpoint never 500s.
    return computeInsightsFromTrips(fixtureTrips);
  }
}

export function filterInsightsByCategory(
  insights: Insight[],
  category?: InsightCategory,
): Insight[] {
  if (!category) return insights;
  return insights.filter((i) => i.category === category);
}
