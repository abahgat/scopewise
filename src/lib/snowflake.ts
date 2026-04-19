/**
 * Snowflake connection layer.
 *
 * Uses key-pair authentication from base64-encoded PEM in
 * `SNOWFLAKE_PRIVATE_KEY_B64`. All reads go through a lazy singleton so
 * Next.js Route Handlers don't spin up a new socket per request.
 *
 * When any required env var is missing or `USE_MOCK_DATA=1`, callers should
 * short-circuit to the fixture aggregations via `shouldUseMockData()`.
 */

import type { Binds, Connection } from 'snowflake-sdk';

const REQUIRED_ENV = [
  'SNOWFLAKE_ACCOUNT',
  'SNOWFLAKE_USER',
  'SNOWFLAKE_PRIVATE_KEY_B64',
  'SNOWFLAKE_WAREHOUSE',
  'SNOWFLAKE_DATABASE',
  'SNOWFLAKE_SCHEMA',
] as const;

let _conn: Connection | null = null;
let _connecting: Promise<Connection> | null = null;

export function isSnowflakeConfigured(): boolean {
  return REQUIRED_ENV.every((k) => {
    const v = process.env[k];
    return typeof v === 'string' && v.length > 0;
  });
}

export function shouldUseMockData(): boolean {
  return process.env.USE_MOCK_DATA === '1' || !isSnowflakeConfigured();
}

function decodePrivateKey(): string {
  const b64 = process.env.SNOWFLAKE_PRIVATE_KEY_B64 ?? '';
  return Buffer.from(b64, 'base64').toString('utf8');
}

export async function getConnection(): Promise<Connection> {
  if (_conn) return _conn;
  if (_connecting) return _connecting;

  _connecting = (async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sdk = (await import('snowflake-sdk')) as typeof import('snowflake-sdk');

    const connection = sdk.createConnection({
      account: process.env.SNOWFLAKE_ACCOUNT!,
      username: process.env.SNOWFLAKE_USER!,
      authenticator: 'SNOWFLAKE_JWT',
      privateKey: decodePrivateKey(),
      warehouse: process.env.SNOWFLAKE_WAREHOUSE!,
      database: process.env.SNOWFLAKE_DATABASE!,
      schema: process.env.SNOWFLAKE_SCHEMA!,
      role: process.env.SNOWFLAKE_ROLE,
      clientSessionKeepAlive: true,
    });

    await new Promise<void>((resolve, reject) => {
      connection.connect((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    _conn = connection;
    return connection;
  })();

  try {
    return await _connecting;
  } finally {
    _connecting = null;
  }
}

/**
 * Run a parameterised SELECT against Snowflake and return rows as T.
 * Binds are passed through the driver's parameterised query path — do not
 * string-concat user input into `sql`.
 */
export async function query<T = Record<string, unknown>>(
  sql: string,
  binds?: unknown[],
): Promise<T[]> {
  const connection = await getConnection();
  return new Promise<T[]>((resolve, reject) => {
    connection.execute({
      sqlText: sql,
      binds: binds as Binds | undefined,
      complete: (err, _stmt, rows) => {
        if (err) reject(err);
        else resolve((rows ?? []) as T[]);
      },
    });
  });
}
