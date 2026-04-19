/**
 * Gemini agent tool definitions. Every tool works in two modes:
 *   - mock mode (USE_MOCK_DATA=1 or missing Snowflake creds): runs a JS-side
 *     aggregation against `fixtureAggregations` + `fixtureTrips`
 *   - live mode: queries the Snowflake views
 *
 * `run_sql` is the only tool that proxies free-form SQL and must stay the
 * narrowest attack surface — SELECT-only, regex guard, 100-row cap.
 */

import { tool } from 'ai';
import { z } from 'zod';
import { query, shouldUseMockData } from '@/lib/snowflake';
import {
  fixtureAggregations,
  fixtureTrips,
} from '@/lib/mocks/fixture-helpers';
import { filterInsightsByCategory, getInsights } from '@/lib/insights';
import type {
  ChartId,
  ChartSlice,
  Department,
  DepartmentBreakdown,
  TopRoute,
} from '@/lib/types';

/** Block list per CLAUDE.md — must reject these keywords. */
const SQL_WRITE_GUARD =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|MERGE|TRUNCATE|GRANT|REVOKE|USE|SET)\b/i;

/** A SELECT must start the statement (after trimming and stripping leading `WITH` CTEs). */
function isSelectOnly(sql: string): boolean {
  const trimmed = sql.trim().replace(/;+\s*$/g, '');
  return /^(SELECT|WITH)\b/i.test(trimmed);
}

export const tools = {
  run_sql: tool({
    description:
      'Run a read-only SQL query against Snowflake and return the first 100 rows. SELECT/WITH only; any data-modifying keyword is rejected. Prefer the pre-baked tools (get_top_routes, get_department_breakdown, compare_to_benchmark) when they fit.',
    parameters: z.object({
      query: z
        .string()
        .min(5)
        .describe(
          'A read-only SQL statement. Must begin with SELECT or WITH. Available objects: ENRICHED_TRIPS, V_EXEC_SUMMARY, V_DEPT_EMISSIONS_MONTHLY, V_CLASS_BREAKDOWN_MONTHLY, V_TOP_ROUTES.',
        ),
    }),
    execute: async ({ query: sql }) => {
      if (SQL_WRITE_GUARD.test(sql)) {
        return {
          error:
            'Rejected: query contains a forbidden keyword (INSERT/UPDATE/DELETE/DROP/ALTER/CREATE/MERGE/TRUNCATE/GRANT/REVOKE/USE/SET). run_sql is read-only.',
        };
      }
      if (!isSelectOnly(sql)) {
        return {
          error: 'Rejected: query must start with SELECT or WITH.',
        };
      }

      if (shouldUseMockData()) {
        // Intentionally narrow: we don't run arbitrary SQL against JS. Return a
        // small structured sample so the model can reason without hallucinating.
        const sample = fixtureTrips.slice(0, 20);
        return {
          mock: true,
          note:
            'Mock mode: full SQL not executed. Returning first 20 trips for context. Prefer the pre-baked tools for real aggregates.',
          row_count: sample.length,
          rows: sample,
        };
      }

      try {
        const rows = await query(sql, []);
        return {
          mock: false,
          row_count: Math.min(rows.length, 100),
          rows: rows.slice(0, 100),
        };
      } catch (err) {
        return {
          error: `Snowflake error: ${(err as Error).message}`,
        };
      }
    },
  }),

  get_top_routes: tool({
    description:
      'Top routes by total kg CO2e. Optionally filter by department. Returns at most `limit` rows (default 10).',
    parameters: z.object({
      limit: z.number().int().min(1).max(50).optional().default(10),
      dept: z
        .enum([
          'SALES',
          'ENGINEERING',
          'EXEC',
          'MARKETING',
          'OPERATIONS',
          'FINANCE',
        ])
        .optional()
        .describe('Filter to trips from this department only.'),
    }),
    execute: async ({ limit, dept }) => {
      const cap = limit ?? 10;
      if (shouldUseMockData()) {
        if (!dept) {
          return {
            source: 'Google TIM (specific-flight model)',
            routes: fixtureAggregations.topRoutes(cap),
          };
        }
        const filtered = fixtureTrips.filter((t) => t.department === dept);
        const byRoute = new Map<string, { flights: number; total: number }>();
        for (const t of filtered) {
          const key = `${t.origin_iata}-${t.destination_iata}`;
          const r = byRoute.get(key) ?? { flights: 0, total: 0 };
          r.flights += 1;
          r.total += t.emissions_kg_co2e;
          byRoute.set(key, r);
        }
        const totalAll = filtered.reduce(
          (s, t) => s + t.emissions_kg_co2e,
          0,
        );
        const routes: TopRoute[] = Array.from(byRoute.entries())
          .map(([k, r]) => {
            const [origin, destination] = k.split('-');
            return {
              origin,
              destination,
              flights: r.flights,
              total_kg: +r.total.toFixed(1),
              pct_of_total:
                totalAll > 0 ? +((r.total / totalAll) * 100).toFixed(1) : 0,
            };
          })
          .sort((a, b) => b.total_kg - a.total_kg)
          .slice(0, cap);
        return { source: 'Google TIM (specific-flight model)', routes };
      }

      const binds: unknown[] = [];
      let sql = `SELECT origin, destination, flights, total_kg, pct_of_total FROM V_TOP_ROUTES`;
      if (dept) {
        sql = `SELECT origin_iata AS origin, destination_iata AS destination, COUNT(*) AS flights, SUM(emissions_kg_co2e) AS total_kg, 100.0 * SUM(emissions_kg_co2e) / NULLIF(SUM(SUM(emissions_kg_co2e)) OVER (), 0) AS pct_of_total FROM ENRICHED_TRIPS WHERE department = ? GROUP BY origin_iata, destination_iata ORDER BY total_kg DESC LIMIT ?`;
        binds.push(dept, cap);
      } else {
        sql += ` LIMIT ?`;
        binds.push(cap);
      }
      const rows = await query<TopRoute>(sql, binds);
      return { source: 'Google TIM (specific-flight model)', routes: rows };
    },
  }),

  get_department_breakdown: tool({
    description:
      'Per-department emissions breakdown. `period` is "all" (default), "ytd", or a YYYY-MM month.',
    parameters: z.object({
      period: z
        .string()
        .optional()
        .default('all')
        .describe('"all", "ytd", or a specific month YYYY-MM.'),
    }),
    execute: async ({ period }) => {
      const p = period ?? 'all';
      if (shouldUseMockData()) {
        let trips = fixtureTrips;
        if (p === 'ytd') {
          const year = new Date().getUTCFullYear().toString();
          trips = trips.filter((t) => t.departure_date.startsWith(year));
        } else if (/^\d{4}-\d{2}$/.test(p)) {
          trips = trips.filter((t) => t.departure_date.startsWith(p));
        }
        const byDept = new Map<
          Department,
          { total: number; employees: Set<string>; flights: number }
        >();
        for (const t of trips) {
          const d = byDept.get(t.department) ?? {
            total: 0,
            employees: new Set<string>(),
            flights: 0,
          };
          d.total += t.emissions_kg_co2e;
          d.employees.add(t.employee_id);
          d.flights += 1;
          byDept.set(t.department, d);
        }
        const breakdown: DepartmentBreakdown = Array.from(
          byDept.entries(),
        ).map(([department, d]) => ({
          department,
          total_kg: +d.total.toFixed(1),
          kg_per_employee: +(d.total / d.employees.size).toFixed(1),
          flight_count: d.flights,
        }));
        return {
          source: 'Google TIM (specific-flight model)',
          period: p,
          breakdown,
        };
      }

      let sql = `SELECT department, SUM(total_kg) AS total_kg, SUM(total_kg) / NULLIF(COUNT(DISTINCT employee_id), 0) AS kg_per_employee, SUM(flight_count) AS flight_count FROM V_DEPT_EMISSIONS_MONTHLY GROUP BY department ORDER BY total_kg DESC`;
      const binds: unknown[] = [];
      if (/^\d{4}-\d{2}$/.test(p)) {
        sql = `SELECT department, SUM(total_kg) AS total_kg, SUM(total_kg) / NULLIF(COUNT(DISTINCT employee_id), 0) AS kg_per_employee, SUM(flight_count) AS flight_count FROM V_DEPT_EMISSIONS_MONTHLY WHERE month = ? GROUP BY department ORDER BY total_kg DESC`;
        binds.push(p);
      } else if (p === 'ytd') {
        sql = `SELECT department, SUM(total_kg) AS total_kg, SUM(total_kg) / NULLIF(COUNT(DISTINCT employee_id), 0) AS kg_per_employee, SUM(flight_count) AS flight_count FROM V_DEPT_EMISSIONS_MONTHLY WHERE month LIKE ? GROUP BY department ORDER BY total_kg DESC`;
        binds.push(`${new Date().getUTCFullYear()}-%`);
      }
      const rows = await query<DepartmentBreakdown[number]>(sql, binds);
      return {
        source: 'Google TIM (specific-flight model)',
        period: p,
        breakdown: rows,
      };
    },
  }),

  compare_to_benchmark: tool({
    description:
      'Compare a department\'s kg-per-employee emissions against the company average. Returns { dept, dept_avg, company_avg, delta_pct }.',
    parameters: z.object({
      dept: z.enum([
        'SALES',
        'ENGINEERING',
        'EXEC',
        'MARKETING',
        'OPERATIONS',
        'FINANCE',
      ]),
    }),
    execute: async ({ dept }) => {
      const breakdown = shouldUseMockData()
        ? fixtureAggregations.departmentBreakdown()
        : await query<DepartmentBreakdown[number]>(
            `SELECT department, SUM(total_kg) AS total_kg, SUM(total_kg) / NULLIF(COUNT(DISTINCT employee_id), 0) AS kg_per_employee, SUM(flight_count) AS flight_count FROM V_DEPT_EMISSIONS_MONTHLY GROUP BY department`,
          );

      const row = breakdown.find((r) => r.department === dept);
      if (!row) {
        return {
          error: `No data for department ${dept}.`,
        };
      }
      const companyAvg =
        breakdown.reduce((s, r) => s + r.kg_per_employee, 0) /
        breakdown.length;
      const delta =
        companyAvg === 0
          ? 0
          : ((row.kg_per_employee - companyAvg) / companyAvg) * 100;
      return {
        source: 'Google TIM (specific-flight model)',
        dept,
        dept_avg: +row.kg_per_employee.toFixed(1),
        company_avg: +companyAvg.toFixed(1),
        delta_pct: +delta.toFixed(1),
      };
    },
  }),

  get_insights: tool({
    description:
      'Return ScopeWise policy-intervention insights (actual vs cabin-agnostic TIM baseline). Each insight names a category, a narrative, and an estimated annual impact in tCO2e. Optionally filter by category. Use this over run_sql for "what should we change / biggest opportunities" questions.',
    parameters: z.object({
      category: z
        .enum([
          'HIGH_RATIO_ROUTE',
          'DEPT_BUSINESS_OVERUSE',
          'UNDERUSED_ECONOMY_OPPORTUNITY',
          'SHORT_HAUL_UPGRADE_PATTERN',
        ])
        .optional()
        .describe('If set, return only insights in this category.'),
    }),
    execute: async ({ category }) => {
      const all = await getInsights();
      const filtered = filterInsightsByCategory(all, category);
      return {
        source: 'Google TIM (specific-flight vs typical-flight models)',
        count: filtered.length,
        insights: filtered,
      };
    },
  }),

  explain_chart: tool({
    description:
      'Return the data slice backing one of the dashboard charts so the user can be narrated through what they are looking at. chart_id is one of: kpis, department_breakdown, emissions_timeline, top_routes.',
    parameters: z.object({
      chart_id: z.enum([
        'kpis',
        'department_breakdown',
        'emissions_timeline',
        'top_routes',
      ]),
    }),
    execute: async ({ chart_id }): Promise<ChartSlice> => {
      const id = chart_id as ChartId;
      switch (id) {
        case 'kpis':
          return {
            chart_id: 'kpis',
            description:
              'Headline KPI cards: total tCO2e over the 18-month window, per-employee average, trend vs prior period, and total flight count. Source: Google TIM (specific-flight model).',
            data: fixtureAggregations.kpis(),
          };
        case 'department_breakdown':
          return {
            chart_id: 'department_breakdown',
            description:
              'Horizontal bar chart of kg CO2e per employee by department. Highlights which teams travel the most intensively, normalised by headcount.',
            data: fixtureAggregations.departmentBreakdown(),
          };
        case 'emissions_timeline':
          return {
            chart_id: 'emissions_timeline',
            description:
              'Monthly stacked area chart of kg CO2e by class of service. The business/first slice reveals the premium-cabin emissions multiplier.',
            data: fixtureAggregations.timeseries(),
          };
        case 'top_routes':
          return {
            chart_id: 'top_routes',
            description:
              'Top routes by total kg CO2e, with flight count and share of company total. Useful for identifying consolidation opportunities.',
            data: fixtureAggregations.topRoutes(10),
          };
      }
    },
  }),
};

export type ScopeWiseTools = typeof tools;
