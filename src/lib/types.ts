/**
 * Shared contract types — frozen in Phase 0, consumed by every workstream.
 * If an agent needs a new field, surface the request — do not edit mid-flight.
 */

export type Department =
  | 'SALES'
  | 'ENGINEERING'
  | 'EXEC'
  | 'MARKETING'
  | 'OPERATIONS'
  | 'FINANCE';

export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';

export type TripPurpose = 'CLIENT' | 'INTERNAL' | 'CONFERENCE' | 'RECRUITING';

export type BookingChannel = 'CONCUR' | 'DIRECT' | 'AGENT';

export type EmissionsSource = 'TIM_SPECIFIC';

export interface RealFlight {
  carrier: string;           // 2-char IATA, e.g. "BA"
  flight_number: string;     // e.g. "177"
  origin: string;            // 3-char IATA, e.g. "LHR"
  destination: string;       // 3-char IATA, e.g. "JFK"
  typical_aircraft?: string; // e.g. "B77W"
}

export interface Employee {
  employee_id: string;
  employee_name: string;
  department: Department;
  home_airport: string;      // 3-char IATA
}

export interface RawTrip {
  trip_id: string;
  employee_id: string;
  employee_name: string;
  department: Department;
  home_airport: string;
  origin_iata: string;
  destination_iata: string;
  carrier_iata: string;
  flight_number: string;
  departure_date: string;    // YYYY-MM-DD
  class_of_service: CabinClass;
  booking_channel: BookingChannel;
  cost_usd: number;
  purpose: TripPurpose;
}

export interface EnrichedTrip extends RawTrip {
  emissions_kg_co2e: number;
  emissions_source: EmissionsSource;
  tim_model_version: string;
  enriched_at: string;                        // ISO timestamp
  /**
   * Cabin-agnostic baseline from `computeTypicalFlightEmissions`.
   * Null when Google has no typical data for the route.
   * Optional to keep older fixture/data valid during migration.
   */
  typical_emissions_kg_co2e?: number | null;
}

export interface KpiResponse {
  totalTCO2e: number;
  perEmployeeAvg: number;
  trendPct: number;
  flightCount: number;
}

export interface DepartmentBreakdownRow {
  department: Department;
  kg_per_employee: number;
  total_kg: number;
  flight_count: number;
}
export type DepartmentBreakdown = DepartmentBreakdownRow[];

export interface TimeSeriesPoint {
  month: string;             // YYYY-MM
  economy: number;
  premium_economy: number;
  business: number;
  first: number;
}

export interface TopRoute {
  origin: string;
  destination: string;
  flights: number;
  total_kg: number;
  pct_of_total: number;
  /** Avg ratio of actual vs cabin-agnostic typical; null when typical unavailable for any leg. */
  avg_ratio?: number | null;
}

/** Per-trip actual vs typical comparison (null ratio when typical is missing for the route). */
export interface TripDelta extends EnrichedTrip {
  typical_emissions_kg_co2e: number | null;
  ratio: number | null;
}

/** Per-route aggregate for the baseline-comparison table. */
export interface RouteDelta {
  origin: string;
  destination: string;
  flights: number;
  total_actual_kg: number;
  total_typical_kg: number;
  avg_ratio: number;
  pct_of_total: number;
}

export type InsightCategory =
  | 'HIGH_RATIO_ROUTE'
  | 'DEPT_BUSINESS_OVERUSE'
  | 'UNDERUSED_ECONOMY_OPPORTUNITY'
  | 'SHORT_HAUL_UPGRADE_PATTERN';

export interface Insight {
  id: string;
  category: InsightCategory;
  title: string;
  narrative: string;
  impact_tco2e: number;    // estimated annualized savings
  impact_pct: number;      // share of current emissions addressed
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  evidence_query?: string; // SQL view / aggregation that produced the insight
}

/** Chart identifiers for the agent's explain_chart tool. */
export type ChartId =
  | 'kpis'
  | 'department_breakdown'
  | 'emissions_timeline'
  | 'top_routes';

export interface ChartSlice {
  chart_id: ChartId;
  description: string;
  data: unknown;
}
