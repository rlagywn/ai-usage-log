/*
  DB 접속. 서버에서만 쓴다. 지금은 "놓친 욕설" 제보(단어 하나)만 저장한다.
  - DATABASE_URL이 있으면 그 Postgres(Neon 등)에 연결한다.
  - 없으면 설치 없이 도는 내장 Postgres(PGlite)를 .data/pglite 폴더에 만든다(개발용).
  두 경우 모두 같은 SQL을 쓰고, 값은 항상 $1, $2 파라미터로 넘긴다(SQL 주입 방지).
*/

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS reports (
    id         SERIAL PRIMARY KEY,
    word       TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('missed', 'wrong')),
    status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    handled_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status, created_at DESC)`,
];

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    return { query: async (q, p = []) => (await sql.query(q, p)) as never };
  }
  // Vercel처럼 프로젝트 폴더에 쓸 수 없는 곳에서는 /tmp를 쓴다(서버가 다시 뜨면 비워진다). 오래 보관하려면 DATABASE_URL을 넣는다
  const dir = process.env.PGLITE_DIR || (process.env.VERCEL ? '/tmp/pglite' : './.data/pglite');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(dir, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(dir);
  return { query: async (q, p = []) => (await pg.query(q, p)).rows as never };
}

async function init(db: Db) {
  for (const s of SCHEMA) await db.query(s);
}

// 개발 서버가 코드를 다시 불러와도 연결을 하나만 쓰도록 전역에 둔다
const g = globalThis as unknown as { __aiLogDb?: Promise<Db> };
export function getDb(): Promise<Db> {
  if (!g.__aiLogDb) {
    g.__aiLogDb = connect().then(async (db) => { await init(db); return db; });
    g.__aiLogDb.catch(() => { g.__aiLogDb = undefined; });
  }
  return g.__aiLogDb;
}
