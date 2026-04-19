/**
 * bootstrap-snowflake.ts — one-shot provisioning + load into Snowflake.
 *
 * Reads:  sql/schema.sql, data/employees.csv, data/raw_trips.csv,
 *         data/enriched_trips.csv
 * Writes: SCOPEWISE database objects + loaded rows.
 *
 * Env:
 *   SNOWFLAKE_ACCOUNT          (required) e.g. abc-xy12345
 *   SNOWFLAKE_USER             (required)
 *   SNOWFLAKE_PASSWORD         (required if SNOWFLAKE_PRIVATE_KEY_B64 unset)
 *   SNOWFLAKE_PRIVATE_KEY_B64  (optional, base64 of PEM for key-pair auth)
 *   SNOWFLAKE_WAREHOUSE        default COMPUTE_WH
 *   SNOWFLAKE_DATABASE         default SCOPEWISE
 *   SNOWFLAKE_SCHEMA           default PUBLIC
 *   SNOWFLAKE_ROLE             optional
 *
 * Usage:
 *   npx tsx scripts/bootstrap-snowflake.ts
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import snowflake from 'snowflake-sdk';

type Row = Record<string, unknown>;

interface ConnConfig {
  account: string;
  username: string;
  warehouse: string;
  database: string;
  schema: string;
  role?: string;
  password?: string;
  privateKey?: string;
  authenticator?: string;
}

function getEnv(name: string, required = true, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (required && !v) throw new Error(`Missing env ${name}`);
  return v ?? '';
}

function buildConfig(): ConnConfig {
  const account = getEnv('SNOWFLAKE_ACCOUNT');
  const username = getEnv('SNOWFLAKE_USER');
  const warehouse = getEnv('SNOWFLAKE_WAREHOUSE', false, 'COMPUTE_WH');
  const database = getEnv('SNOWFLAKE_DATABASE', false, 'SCOPEWISE');
  const schema = getEnv('SNOWFLAKE_SCHEMA', false, 'PUBLIC');
  const role = process.env.SNOWFLAKE_ROLE;

  const cfg: ConnConfig = { account, username, warehouse, database, schema, role };

  const pkB64 = process.env.SNOWFLAKE_PRIVATE_KEY_B64;
  if (pkB64) {
    cfg.privateKey = Buffer.from(pkB64, 'base64').toString('utf-8');
    cfg.authenticator = 'SNOWFLAKE_JWT';
  } else if (process.env.SNOWFLAKE_PASSWORD) {
    cfg.password = process.env.SNOWFLAKE_PASSWORD;
  } else {
    throw new Error('Set SNOWFLAKE_PASSWORD or SNOWFLAKE_PRIVATE_KEY_B64');
  }

  return cfg;
}

function connect(cfg: ConnConfig): Promise<snowflake.Connection> {
  return new Promise((resolveP, reject) => {
    // sdk type may be missing privateKey/authenticator fields in older releases.
    const connectOptions: Record<string, unknown> = {
      account: cfg.account,
      username: cfg.username,
      warehouse: cfg.warehouse,
      database: cfg.database,
      schema: cfg.schema,
      role: cfg.role,
      password: cfg.password,
      privateKey: cfg.privateKey,
      authenticator: cfg.authenticator,
    };
    const conn = snowflake.createConnection(
      connectOptions as unknown as Parameters<typeof snowflake.createConnection>[0],
    );
    conn.connect((err) => {
      if (err) return reject(err);
      resolveP(conn);
    });
  });
}

function execute(conn: snowflake.Connection, sqlText: string): Promise<Row[]> {
  return new Promise((resolveP, reject) => {
    conn.execute({
      sqlText,
      complete: (err, _stmt, rows) => {
        if (err) return reject(err);
        resolveP((rows ?? []) as Row[]);
      },
    });
  });
}

function splitStatements(sql: string): string[] {
  // Naive splitter — strips line comments, splits on ;, trims empties.
  const noLineComments = sql
    .split(/\r?\n/)
    .map((l) => (l.trim().startsWith('--') ? '' : l))
    .join('\n');
  return noLineComments
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function runSchema(conn: snowflake.Connection) {
  const path = resolve(process.cwd(), 'sql/schema.sql');
  const body = readFileSync(path, 'utf-8');
  const stmts = splitStatements(body);
  // eslint-disable-next-line no-console
  console.log(`Executing ${stmts.length} schema statements from ${path}`);
  for (let i = 0; i < stmts.length; i++) {
    const s = stmts[i];
    // eslint-disable-next-line no-console
    console.log(`  [${i + 1}/${stmts.length}] ${s.slice(0, 80).replace(/\s+/g, ' ')}...`);
    await execute(conn, s);
  }
}

async function putAndCopy(conn: snowflake.Connection) {
  const files: Array<{ localPath: string; stageSub: string; table: string; columns: string[] }> = [
    {
      localPath: resolve(process.cwd(), 'data/employees.csv'),
      stageSub: 'employees',
      table: 'EMPLOYEES',
      columns: ['employee_id', 'employee_name', 'department', 'home_airport'],
    },
    {
      localPath: resolve(process.cwd(), 'data/raw_trips.csv'),
      stageSub: 'raw_trips',
      table: 'RAW_TRIPS',
      columns: [
        'trip_id', 'employee_id', 'employee_name', 'department', 'home_airport',
        'origin_iata', 'destination_iata', 'carrier_iata', 'flight_number',
        'departure_date', 'class_of_service', 'booking_channel', 'cost_usd', 'purpose',
      ],
    },
    {
      localPath: resolve(process.cwd(), 'data/enriched_trips.csv'),
      stageSub: 'enriched_trips',
      table: 'ENRICHED_TRIPS',
      columns: [
        'trip_id', 'employee_id', 'employee_name', 'department', 'home_airport',
        'origin_iata', 'destination_iata', 'carrier_iata', 'flight_number',
        'departure_date', 'class_of_service', 'booking_channel', 'cost_usd', 'purpose',
        'emissions_kg_co2e', 'emissions_source', 'tim_model_version', 'enriched_at',
        'typical_emissions_kg_co2e',
      ],
    },
  ];

  for (const f of files) {
    // eslint-disable-next-line no-console
    console.log(`PUT ${f.localPath} → @SCOPEWISE_STAGE/${f.stageSub}/`);
    await execute(
      conn,
      `PUT file://${f.localPath} @SCOPEWISE_STAGE/${f.stageSub}/ OVERWRITE = TRUE AUTO_COMPRESS = TRUE`,
    );
    await execute(conn, `TRUNCATE TABLE ${f.table}`);
    const colList = f.columns.join(', ');
    // eslint-disable-next-line no-console
    console.log(`COPY INTO ${f.table}`);
    await execute(
      conn,
      `COPY INTO ${f.table} (${colList})
       FROM @SCOPEWISE_STAGE/${f.stageSub}/
       FILE_FORMAT = (FORMAT_NAME = SCOPEWISE_CSV)
       ON_ERROR = 'ABORT_STATEMENT'`,
    );
  }
}

async function verify(conn: snowflake.Connection) {
  const [row] = await execute(
    conn,
    `SELECT
       COUNT(*) AS total_rows,
       SUM(IFF(emissions_source = 'TIM_SPECIFIC', 1, 0)) AS tim_specific_rows,
       SUM(IFF(emissions_source <> 'TIM_SPECIFIC', 1, 0)) AS fallback_rows
     FROM ENRICHED_TRIPS`,
  );
  // eslint-disable-next-line no-console
  console.log('ENRICHED_TRIPS integrity:', row);
  const fallback = Number((row as Record<string, unknown>)['FALLBACK_ROWS'] ?? 0);
  if (fallback > 0) throw new Error(`${fallback} rows are not TIM_SPECIFIC`);
}

async function main() {
  const cfg = buildConfig();
  // eslint-disable-next-line no-console
  console.log(`Connecting as ${cfg.username}@${cfg.account} (db=${cfg.database})`);
  const conn = await connect(cfg);

  try {
    await runSchema(conn);
    // Re-select to make sure we're on the right db/schema/warehouse for PUT.
    await execute(conn, `USE WAREHOUSE ${cfg.warehouse}`);
    await execute(conn, `USE DATABASE ${cfg.database}`);
    await execute(conn, `USE SCHEMA ${cfg.schema}`);
    await putAndCopy(conn);
    await verify(conn);
    // eslint-disable-next-line no-console
    console.log('Bootstrap complete.');
  } finally {
    await new Promise<void>((r) => conn.destroy((err) => {
      if (err) {
        // eslint-disable-next-line no-console
        console.warn('Destroy warning:', err.message);
      }
      r();
    }));
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('FATAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
