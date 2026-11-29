import postgres from "postgres";

export type BoundStatement = {
  sql: string;
  args: unknown[];
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
  run: () => Promise<void>;
};

export type TrackerDb = {
  prepare: (sql: string) => {
    bind: (...args: unknown[]) => BoundStatement;
  };
  batch: (stmts: BoundStatement[]) => Promise<void>;
};

let client: ReturnType<typeof postgres> | null = null;

function getSqlClient() {
  if (client) return client;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Set your Supabase Postgres connection string in .env.local.",
    );
  }
  client = postgres(url, {
    prepare: false, // Required for Supabase Transaction Pooler (PgBouncer)
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });
  return client;
}

/**
 * Converts SQLite-style `?` positional placeholders into Postgres `$1, $2, ...`.
 * Respects single-quoted SQL string literals.
 */
function toPgPlaceholders(query: string): string {
  let index = 0;
  let inSingleQuote = false;
  let out = "";
  for (let i = 0; i < query.length; i++) {
    const ch = query[i];
    if (ch === "'") {
      if (inSingleQuote && query[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === "?" && !inSingleQuote) {
      index++;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

export function getPostgresDb(): TrackerDb {
  const sql = getSqlClient();

  return {
    prepare(rawSql: string) {
      const pgSql = toPgPlaceholders(rawSql);
      return {
        bind(...args: unknown[]): BoundStatement {
          return {
            sql: pgSql,
            args,
            async first<T = Record<string, unknown>>() {
              const rows = await sql.unsafe(pgSql, args as never[]);
              return (rows[0] as T | undefined) ?? null;
            },
            async all<T = Record<string, unknown>>() {
              const rows = await sql.unsafe(pgSql, args as never[]);
              return { results: Array.from(rows) as T[] };
            },
            async run() {
              await sql.unsafe(pgSql, args as never[]);
            },
          };
        },
      };
    },
    async batch(stmts: BoundStatement[]) {
      if (!stmts.length) return;
      await sql.begin(async (tx) => {
        for (const s of stmts) {
          await tx.unsafe(s.sql, s.args as never[]);
        }
      });
    },
  };
}
