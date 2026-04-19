/**
 * GET /api/dashboard/departments → DepartmentBreakdown
 * Mock mode uses fixtureAggregations; live mode aggregates V_DEPT_EMISSIONS_MONTHLY.
 */

import { NextResponse } from 'next/server';
import { query, shouldUseMockData } from '@/lib/snowflake';
import { fixtureAggregations } from '@/lib/mocks/fixture-helpers';
import type { Department, DepartmentBreakdown } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ViewRow = {
  DEPARTMENT: Department;
  TOTAL_KG: number | string;
  KG_PER_EMPLOYEE: number | string;
  FLIGHT_COUNT: number | string;
};

export async function GET() {
  if (shouldUseMockData()) {
    const body: DepartmentBreakdown = fixtureAggregations.departmentBreakdown();
    return NextResponse.json(body);
  }

  try {
    const rows = await query<ViewRow>(
      `SELECT department AS DEPARTMENT,
              SUM(total_kg) AS TOTAL_KG,
              SUM(total_kg) / NULLIF(COUNT(DISTINCT employee_id), 0) AS KG_PER_EMPLOYEE,
              SUM(flight_count) AS FLIGHT_COUNT
         FROM V_DEPT_EMISSIONS_MONTHLY
        GROUP BY department
        ORDER BY TOTAL_KG DESC`,
    );
    const body: DepartmentBreakdown = rows.map((r) => ({
      department: r.DEPARTMENT,
      total_kg: Number(r.TOTAL_KG),
      kg_per_employee: Number(r.KG_PER_EMPLOYEE),
      flight_count: Number(r.FLIGHT_COUNT),
    }));
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json(
      { error: 'Snowflake query failed', detail: (err as Error).message },
      { status: 500 },
    );
  }
}
