import { NextRequest, NextResponse } from "next/server";
import { getDatabase, getSessionUser } from "@/lib/cloudflare/server";

type Filter = { op: string; column: string; value?: unknown; extra?: unknown };
type Spec = { table?: string; operation: string; values?: unknown; filters?: Filter[]; orders?: Array<{ column: string; ascending: boolean }>; limit?: number; range?: [number, number]; rpc?: string; params?: Record<string, unknown>; count?: string };
type Row = Record<string, any>;

function compare(row: Row, filter: Filter): boolean {
  const current = row[filter.column];
  switch (filter.op) {
    case "eq": return current === filter.value;
    case "neq": return current !== filter.value;
    case "gt": return current > (filter.value as any);
    case "gte": return current >= (filter.value as any);
    case "lt": return current < (filter.value as any);
    case "lte": return current <= (filter.value as any);
    case "is": return filter.value === null ? current == null : current === filter.value;
    case "in": return Array.isArray(filter.value) && filter.value.includes(current);
    case "contains": return Array.isArray(current) && Array.isArray(filter.value) && filter.value.every((value) => current.includes(value));
    case "not": return filter.extra === "is" && filter.value === true ? current !== true : current !== filter.value;
    case "or": return String(filter.value ?? "").split(",").some((part) => { const [column, op, ...rest] = part.split("."); const value = rest.join(".").replaceAll("%", ""); return op === "ilike" ? String(row[column] ?? "").toLocaleLowerCase("tr").includes(value.toLocaleLowerCase("tr")) : row[column] === value; });
    default: return true;
  }
}

async function rowsFor(db: D1Database, table: string): Promise<Row[]> {
  if (table === "profiles") {
    const users = await db.prepare("SELECT id,email,full_name,phone,role,is_approved,approved_by,approved_at,created_at,updated_at FROM app_users").all<Row>();
    return users.results;
  }
  const result = await db.prepare("SELECT id,data,created_at,updated_at FROM app_records WHERE table_name=?").bind(table).all<{ id: string; data: string; created_at: string; updated_at: string }>();
  return result.results.map((item) => ({ id: item.id, ...JSON.parse(item.data), created_at: JSON.parse(item.data).created_at ?? item.created_at, updated_at: JSON.parse(item.data).updated_at ?? item.updated_at }));
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Oturum gerekli" }, { status: 401 });
  const spec = await request.json() as Spec;
  const db = await getDatabase();
  if (spec.operation === "rpc") return handleRpc(db, spec.rpc ?? "", spec.params ?? {}, String(user.id));
  const table = spec.table;
  if (!table || !/^[a-z][a-z0-9_]*$/.test(table)) return NextResponse.json({ error: "Geçersiz tablo" }, { status: 400 });
  if (spec.operation === "select") {
    let rows = await rowsFor(db, table);
    rows = rows.filter((row) => (spec.filters ?? []).every((filter) => compare(row, filter)));
    for (const order of [...(spec.orders ?? [])].reverse()) rows.sort((a, b) => (a[order.column] > b[order.column] ? 1 : a[order.column] < b[order.column] ? -1 : 0) * (order.ascending ? 1 : -1));
    const count = rows.length;
    if (spec.range) rows = rows.slice(spec.range[0], spec.range[1] + 1);
    else if (spec.limit) rows = rows.slice(0, spec.limit);
    return NextResponse.json({ data: rows, count });
  }
  if (spec.operation === "insert" || spec.operation === "upsert") {
    const values = Array.isArray(spec.values) ? spec.values : [spec.values];
    const saved: Row[] = [];
    for (const raw of values) {
      const value = { ...(raw as Row) };
      const id = String(value.id ?? crypto.randomUUID());
      const now = new Date().toISOString();
      value.id = id; value.created_at ??= now; value.updated_at = now;
      await db.prepare(`INSERT INTO app_records(table_name,id,data,created_at,updated_at) VALUES(?,?,?,?,?)
        ON CONFLICT(table_name,id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`)
        .bind(table, id, JSON.stringify(value), value.created_at, now).run();
      saved.push(value);
    }
    return NextResponse.json({ data: saved });
  }
  const existing = (await rowsFor(db, table)).filter((row) => (spec.filters ?? []).every((filter) => compare(row, filter)));
  if (spec.operation === "update") {
    const saved: Row[] = [];
    for (const row of existing) {
      const value = { ...row, ...(spec.values as Row), updated_at: new Date().toISOString() };
      await db.prepare("UPDATE app_records SET data=?,updated_at=? WHERE table_name=? AND id=?").bind(JSON.stringify(value), value.updated_at, table, row.id).run();
      saved.push(value);
    }
    return NextResponse.json({ data: saved });
  }
  if (spec.operation === "delete") {
    await db.batch(existing.map((row) => db.prepare("DELETE FROM app_records WHERE table_name=? AND id=?").bind(table, row.id)));
    return NextResponse.json({ data: existing });
  }
  return NextResponse.json({ error: "Desteklenmeyen işlem" }, { status: 400 });
}

async function handleRpc(db: D1Database, name: string, params: Record<string, unknown>, userId: string) {
  if (name === "assign_user_role") {
    await db.prepare("UPDATE app_users SET role=?,is_approved=? WHERE id=?").bind(params.p_role, params.p_role === "pending" ? 0 : 1, params.p_user_id).run();
    return NextResponse.json({ data: true });
  }
  if (name === "update_own_profile") {
    await db.prepare("UPDATE app_users SET full_name=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(params.p_full_name, userId).run();
    return NextResponse.json({ data: true });
  }
  if (name === "cancel_project" || name === "reactivate_cancelled_project") {
    const id = String(params.p_project_id);
    const row = await db.prepare("SELECT data FROM app_records WHERE table_name='projects' AND id=?").bind(id).first<{ data: string }>();
    if (!row) return NextResponse.json({ error: "Proje bulunamadı" }, { status: 404 });
    const value = JSON.parse(row.data);
    Object.assign(value, name === "cancel_project" ? { is_cancelled: true, cancellation_reason: params.p_reason, cancelled_at: new Date().toISOString() } : { is_cancelled: false, cancellation_reason: null, cancelled_at: null });
    await db.prepare("UPDATE app_records SET data=?,updated_at=CURRENT_TIMESTAMP WHERE table_name='projects' AND id=?").bind(JSON.stringify(value), id).run();
    return NextResponse.json({ data: value });
  }
  return NextResponse.json({ data: [] });
}
