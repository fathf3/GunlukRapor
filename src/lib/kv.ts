import { neon } from "@neondatabase/serverless";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Basit anahtar–değer deposu.
 * - DATABASE_URL (veya POSTGRES_URL) varsa: Postgres (Neon) — tek tablo, jsonb.
 * - Yoksa (yerel geliştirme): .data/db.json dosyası.
 */
export type KV = {
  kind: "postgres" | "file";
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  del(key: string): Promise<void>;
  /** fromKey <= key <= toKey aralığındaki kayıtlar (anahtara göre sıralı). */
  range<T>(fromKey: string, toKey: string): Promise<{ key: string; value: T }[]>;
};

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      "Veritabanı bağlı değil. Vercel projesinde Storage sekmesinden bir Neon (Postgres) veritabanı oluşturup projeye bağlayın, ardından yeniden deploy edin.",
    );
  }
}

const TABLE = "gunluk_kv";

/** Sürücü jsonb'yi zaten nesneye çevirir; yine de metin gelirse çöz. */
const fromJson = <T,>(v: unknown): T => (typeof v === "string" ? (JSON.parse(v) as T) : (v as T));

function postgresKV(url: string): KV {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const ensureTable = () =>
    (ready ??= sql
      .query(
        `CREATE TABLE IF NOT EXISTS ${TABLE} (
           key text PRIMARY KEY,
           value jsonb NOT NULL,
           updated_at timestamptz NOT NULL DEFAULT now()
         )`,
      )
      .catch((err) => {
        ready = null;
        throw err;
      }));

  return {
    kind: "postgres",
    async get<T>(key: string) {
      await ensureTable();
      const rows = await sql.query(`SELECT value FROM ${TABLE} WHERE key = $1`, [key]);
      return rows.length ? fromJson<T>(rows[0].value) : null;
    },
    async set<T>(key: string, value: T) {
      await ensureTable();
      await sql.query(
        `INSERT INTO ${TABLE} (key, value) VALUES ($1, $2::jsonb)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key, JSON.stringify(value)],
      );
    },
    async del(key: string) {
      await ensureTable();
      await sql.query(`DELETE FROM ${TABLE} WHERE key = $1`, [key]);
    },
    async range<T>(fromKey: string, toKey: string) {
      await ensureTable();
      const rows = await sql.query(
        `SELECT key, value FROM ${TABLE} WHERE key BETWEEN $1 AND $2 ORDER BY key`,
        [fromKey, toKey],
      );
      return rows.map((r) => ({ key: r.key as string, value: fromJson<T>(r.value) }));
    },
  };
}

function fileKV(): KV {
  const file = path.join(process.cwd(), ".data", "db.json");
  const g = globalThis as unknown as { __gunlukLock?: Promise<unknown> };

  // Aynı süreçteki istekler dosyayı sırayla okuyup yazsın.
  function locked<T>(fn: () => Promise<T>): Promise<T> {
    const prev = g.__gunlukLock ?? Promise.resolve();
    const next = prev.then(fn, fn);
    g.__gunlukLock = next.catch(() => undefined);
    return next;
  }

  async function load(): Promise<Record<string, unknown>> {
    try {
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch {
      return {};
    }
  }

  async function save(data: Record<string, unknown>) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = file + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(data, null, 1), "utf8");
    try {
      await fs.rename(tmp, file);
    } catch {
      await fs.writeFile(file, JSON.stringify(data, null, 1), "utf8");
    }
  }

  return {
    kind: "file",
    get: <T,>(key: string) => locked(async () => ((await load())[key] as T) ?? null),
    set: <T,>(key: string, value: T) =>
      locked(async () => {
        const data = await load();
        data[key] = value;
        await save(data);
      }),
    del: (key: string) =>
      locked(async () => {
        const data = await load();
        delete data[key];
        await save(data);
      }),
    range: <T,>(fromKey: string, toKey: string) =>
      locked(async () => {
        const data = await load();
        return Object.keys(data)
          .filter((k) => k >= fromKey && k <= toKey)
          .sort()
          .map((k) => ({ key: k, value: data[k] as T }));
      }),
  };
}

let cached: KV | null = null;

export function getKV(): KV {
  if (cached) return cached;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) return (cached = postgresKV(url));
  // Vercel'de dosya sistemi kalıcı değil: veritabanı olmadan çalışmayı reddet.
  if (process.env.VERCEL) throw new StorageNotConfiguredError();
  return (cached = fileKV());
}
