/**
 * Conexão com o PostgreSQL (no PDF do professor, o db.js saiu como cópia do schema.sql — este é o certo).
 * DATABASE_URL vem do Render (ou do .env no computador). Nada de senha no código.
 */
import { readFile } from "node:fs/promises";
import pg from "pg";

export function createPool(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL vazio: no Render ele vem do banco; no computador, coloque no .env");
  // o Render exige SSL nas conexões de fora; dentro do Render ("internal URL") não precisa
  const precisaSsl = /render\.com|sslmode=require/.test(url);
  return new pg.Pool({ connectionString: url, ssl: precisaSsl ? { rejectUnauthorized: false } : false, max: 5 });
}

/** Cria as tabelas se ainda não existirem */
export async function migrate(db) {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  await db.query(sql);
}
