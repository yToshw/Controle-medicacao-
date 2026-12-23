import pg from "pg";
import { INIT_SQL } from "./schema-sql.mts";

const { Pool } = pg;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Defina DATABASE_URL antes de rodar db:migrate (ex.: Neon ou Supabase Postgres gratuito).");
    process.exit(1);
  }

  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  const pool = new Pool({
    connectionString: url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    console.log("Aplicando schema 001_init.sql...");
    await pool.query(INIT_SQL);
    const { rows } = await pool.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    );
    console.log("Tabelas disponiveis (" + rows.length + "):", rows.map((r) => r.tablename).join(", "));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Falha na migracao:", err);
  process.exit(1);
});
