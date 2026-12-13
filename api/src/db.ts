import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";

/** The small slice of a D1-style API the app uses, backed by a read-only SQLite file. */
export interface Stmt {
  bind(...values: SQLInputValue[]): Stmt;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
}

export interface Db {
  prepare(sql: string): Stmt;
}

export function openDb(path: string): Db {
  const db = new DatabaseSync(path, { readOnly: true });
  const cache = new Map<string, StatementSync>();
  return {
    prepare(sql) {
      let s = cache.get(sql);
      if (!s) cache.set(sql, (s = db.prepare(sql)));
      const stmt = s;
      const make = (args: SQLInputValue[]): Stmt => ({
        bind: (...values) => make(values),
        all: async <T>() => ({ results: stmt.all(...args) as T[] }),
        first: async <T>() => (stmt.get(...args) as T | undefined) ?? null,
      });
      return make([]);
    },
  };
}
