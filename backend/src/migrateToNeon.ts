import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

type StoreRow = {
  key: string;
  value: string;
  updated_at: string;
};

class MigrationError extends Error {}

function validateBackup(value: unknown): StoreRow[] {
  if (!Array.isArray(value)) {
    throw new MigrationError("Die Sicherung muss eine Liste von Tabellenzeilen enthalten.");
  }
  const keys = new Set<string>();
  for (const row of value) {
    if (
      !row || typeof row.key !== "string" || !row.key || keys.has(row.key) ||
      typeof row.value !== "string" || typeof row.updated_at !== "string"
    ) {
      throw new MigrationError("Die Sicherung enthält ungültige oder doppelte Tabellenzeilen.");
    }
    keys.add(row.key);
  }
  if (!keys.has("history") || !keys.has("shoppingState")) {
    throw new MigrationError("In der Sicherung fehlen Wochenpläne oder Einkaufsstatus.");
  }
  return value;
}

async function withDatabase(
  variable: "SUPABASE_DATABASE_URL" | "DATABASE_URL",
  run: (client: pg.Client) => Promise<void>,
) {
  const connectionString = process.env[variable]?.trim();
  if (!connectionString) throw new MigrationError(`${variable} fehlt.`);
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    await run(client);
  } finally {
    await client.end();
  }
}

async function exportBackup(file: string) {
  await withDatabase("SUPABASE_DATABASE_URL", async (client) => {
    const result = await client.query<StoreRow>(
      `select key, value::text as value, updated_at::text as updated_at
       from public.mealpilot_data order by key`,
    );
    const rows = validateBackup(result.rows);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(rows, null, 2), { flag: "wx", mode: 0o600 });
    console.log(`${rows.length} Tabellenzeilen aus Supabase gesichert.`);
  });
}

async function importBackup(file: string) {
  const backup = validateBackup(JSON.parse(await readFile(file, "utf8")));
  const schema = await readFile(new URL("../../docs/postgres-schema.sql", import.meta.url), "utf8");

  await withDatabase("DATABASE_URL", async (client) => {
    await client.query("begin");
    try {
      await client.query(schema);
      await client.query("lock table public.mealpilot_data in share row exclusive mode");
      await client.query(
        `create temporary table mealpilot_import (like public.mealpilot_data including all)
         on commit drop`,
      );
      for (const { key, value, updated_at } of backup) {
        await client.query(
          "insert into mealpilot_import (key, value, updated_at) values ($1, $2::jsonb, $3::timestamptz)",
          [key, value, updated_at],
        );
      }

      const { rows: [content] } = await client.query<{ matches: boolean; empty: boolean }>(
        `select not exists (
           select 1 from public.mealpilot_data destination
           full join mealpilot_import source using (key)
           where destination.key is null or source.key is null
              or destination.value is distinct from source.value
              or destination.updated_at is distinct from source.updated_at
         ) as matches,
         not exists (select 1 from public.mealpilot_data) as empty`,
      );
      if (!content.matches && !content.empty) {
        throw new MigrationError("Die Zieltabelle enthält abweichende Daten. Import abgebrochen.");
      }
      if (content.empty) {
        await client.query(
          `insert into public.mealpilot_data (key, value, updated_at)
           select key, value, updated_at from mealpilot_import`,
        );
      }

      const { rows: [verified] } = await client.query<{ count: number }>(
        `select count(*)::int as count from public.mealpilot_data destination
         join mealpilot_import source using (key)
         where destination.value = source.value and destination.updated_at = source.updated_at`,
      );
      if (verified.count !== backup.length) {
        throw new MigrationError("Quell- und Zieldaten stimmen nicht überein. Import abgebrochen.");
      }
      await client.query("commit");
      console.log(`${verified.count} Tabellenzeilen in Postgres vollständig verifiziert.`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  });
}

async function main() {
  const [command, file] = process.argv.slice(2);
  if (!file || (command !== "export" && command !== "import")) {
    throw new MigrationError("Aufruf: npm run migrate:neon -- <export|import> <Sicherungsdatei>");
  }
  if (command === "export") await exportBackup(file);
  else await importBackup(file);
}

main().catch((error: unknown) => {
  const message = error instanceof MigrationError ? error.message : "Datei- oder Datenbankfehler.";
  const code = (error as NodeJS.ErrnoException)?.code;
  console.error(`Migration abgebrochen: ${message}${code ? ` (${code})` : ""}`);
  process.exitCode = 1;
});
