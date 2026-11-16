import pg from "pg";

let pool: pg.Pool | undefined;

export function isPostgresEnabled(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function getPool(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL!.trim(),
      max: 5,
      connectionTimeoutMillis: 5_000,
      query_timeout: 10_000,
    });
    pool.on("error", () => {
      console.error("Eine inaktive Postgres-Verbindung wurde getrennt.");
    });
  }
  return pool;
}

export async function checkPostgresStore(): Promise<void> {
  await getPool().query("select 1 from public.mealpilot_data limit 1");
}

export async function readPostgresStore(key: string) {
  const { rows } = await getPool().query<{ value: unknown }>(
    "select value from public.mealpilot_data where key = $1",
    [key],
  );
  return rows[0];
}

export async function writePostgresStore(key: string, value: unknown) {
  await getPool().query(
    `insert into public.mealpilot_data (key, value)
     values ($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}
