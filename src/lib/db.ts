// Database layer: SQLite via Node's built-in node:sqlite (zero native
// downloads, runs anywhere Node 22+ runs). The Prisma schema in
// prisma/schema.prisma documents the same model for Postgres production;
// this adapter exposes the small Prisma-like surface the app uses.
// To move to Postgres: swap this file for `new PrismaClient()` and run
// `prisma db push` — no other code changes needed.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import path from "node:path";

// On Vercel the project filesystem is read-only except /tmp, so copy the
// seeded demo DB there on cold start (demo data resets on redeploy/cold
// start; use Postgres for real persistence).
let dbPath = process.env.SQLITE_PATH || path.join(process.cwd(), "prisma", "dev.db");
if (!process.env.SQLITE_PATH && process.env.VERCEL) {
  const tmpDb = "/tmp/clinic-dev.db";
  if (!existsSync(tmpDb)) copyFileSync(dbPath, tmpDb);
  dbPath = tmpDb;
}
mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(readFileSync(path.join(process.cwd(), "prisma", "schema.sql"), "utf8"));

type Row = Record<string, any>;
const boolCols = new Set(["active", "closed"]);
const fix = (r: Row | undefined) => {
  if (!r) return r;
  const o = { ...r };
  for (const k of Object.keys(o)) if (boolCols.has(k)) o[k] = !!o[k];
  return o;
};
const val = (v: any) => (typeof v === "boolean" ? (v ? 1 : 0) : v ?? null);

function whereClause(where: Row = {}) {
  const parts: string[] = []; const args: any[] = [];
  for (const [k, v] of Object.entries(where)) {
    if (v && typeof v === "object" && "not" in v) { parts.push(`${k} != ?`); args.push(val(v.not)); }
    else { parts.push(`${k} = ?`); args.push(val(v)); }
  }
  return { sql: parts.length ? " WHERE " + parts.join(" AND ") : "", args };
}

function model(table: string, relations: Record<string, [string, string]> = {}) {
  const withRelations = (row: Row, include?: Row) => {
    const o = fix(row)!;
    if (include) for (const [rel, [rt, fk]] of Object.entries(relations))
      if (include[rel]) o[rel] = fix(db.prepare(`SELECT * FROM ${rt} WHERE id=?`).get(row[fk]) as Row);
    return o;
  };
  return {
    async findMany(opts: any = {}) {
      const { sql, args } = whereClause(opts.where);
      let q = `SELECT ${opts.select ? Object.keys(opts.select).join(",") : "*"} FROM ${table}${sql}`;
      if (opts.orderBy) {
        const obs = Array.isArray(opts.orderBy) ? opts.orderBy : [opts.orderBy];
        q += " ORDER BY " + obs.flatMap((o: Row) => Object.entries(o).map(([k, d]) => `${k} ${String(d).toUpperCase()}`)).join(", ");
      }
      if (opts.take) q += ` LIMIT ${Number(opts.take)}`;
      return (db.prepare(q).all(...args) as Row[]).map((r) => withRelations(r, opts.include));
    },
    async findUnique({ where, include }: any) {
      const { sql, args } = whereClause(where);
      const row = db.prepare(`SELECT * FROM ${table}${sql}`).get(...args) as Row | undefined;
      return row ? withRelations(row, include) : null;
    },
    async create({ data, include }: any) {
      const cols = Object.keys(data);
      const info = db.prepare(`INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
        .run(...cols.map((c) => val(data[c])));
      const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(Number(info.lastInsertRowid)) as Row;
      return withRelations(row, include);
    },
    async createMany({ data }: any) {
      for (const d of data) await this.create({ data: d });
      return { count: data.length };
    },
    async update({ where, data }: any) {
      const cols = Object.keys(data);
      const { sql, args } = whereClause(where);
      db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c}=?`).join(",")}${sql}`)
        .run(...cols.map((c) => val(data[c])), ...args);
      return this.findUnique({ where });
    },
    async delete({ where }: any) {
      const { sql, args } = whereClause(where);
      db.prepare(`DELETE FROM ${table}${sql}`).run(...args);
      return {};
    },
    async deleteMany() { db.exec(`DELETE FROM ${table}`); return {}; },
    async count(opts: any = {}) {
      const { sql, args } = whereClause(opts.where);
      return (db.prepare(`SELECT COUNT(*) c FROM ${table}${sql}`).get(...args) as Row).c as number;
    },
  };
}

export const prisma = {
  adminUser: model("AdminUser"),
  service: model("Service"),
  doctor: model("Doctor"),
  workingHour: model("WorkingHour"),
  booking: model("Booking", { service: ["Service", "serviceId"], doctor: ["Doctor", "doctorId"] }),
  knowledgeEntry: model("KnowledgeEntry"),
  chatMessage: model("ChatMessage"),
  chatSession: model("ChatSession"),
  async $disconnect() { db.close(); },
};
