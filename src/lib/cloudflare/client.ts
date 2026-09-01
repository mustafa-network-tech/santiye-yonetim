type Filter = { op: string; column: string; value?: unknown; extra?: unknown };
type RequestSpec = { table?: string; operation: string; select?: string; values?: unknown; filters?: Filter[]; orders?: Array<{ column: string; ascending: boolean }>; limit?: number; range?: [number, number]; rpc?: string; params?: Record<string, unknown>; count?: string };
type Result<T = any> = { data: T | null; error: { message: string; code: string } | null; count?: number | null };

async function derivePasswordCredential(email: string, password: string) {
  const normalizedEmail = email.trim().toLocaleLowerCase("tr");
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(`santiye-auth-v1:${normalizedEmail}`),
    iterations: 210_000,
    hash: "SHA-256",
  }, material, 256);
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function request<T>(path: string, body?: unknown, method = "POST"): Promise<Result<T>> {
  try {
    const response = await fetch(path, { method, credentials: "include", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const payload = await response.json().catch(() => ({})) as { data?: unknown; error?: string; code?: string; count?: number };
    if (!response.ok) return { data: null, error: { message: payload.error ?? "İşlem başarısız", code: payload.code ?? "" }, count: payload.count };
    return { data: (payload.data ?? null) as T, error: null, count: payload.count ?? null };
  } catch (error) {
    return { data: null, error: { message: error instanceof Error ? error.message : "Bağlantı hatası", code: "NETWORK_ERROR" } };
  }
}

class QueryBuilder implements PromiseLike<Result> {
  private spec: RequestSpec;
  private mode: "many" | "single" | "maybeSingle" = "many";
  constructor(table: string) { this.spec = { table, operation: "select", filters: [], orders: [] }; }
  select(columns = "*", options?: { count?: string }) { this.spec.select = columns; this.spec.count = options?.count; return this; }
  insert(values: unknown) { this.spec.operation = "insert"; this.spec.values = values; return this; }
  upsert(values: unknown, options?: { onConflict?: string }) { this.spec.operation = "upsert"; this.spec.values = values; if (options?.onConflict) this.spec.params = { onConflict: options.onConflict }; return this; }
  update(values: unknown) { this.spec.operation = "update"; this.spec.values = values; return this; }
  delete() { this.spec.operation = "delete"; return this; }
  eq(column: string, value: unknown) { return this.filter("eq", column, value); }
  neq(column: string, value: unknown) { return this.filter("neq", column, value); }
  gt(column: string, value: unknown) { return this.filter("gt", column, value); }
  gte(column: string, value: unknown) { return this.filter("gte", column, value); }
  lt(column: string, value: unknown) { return this.filter("lt", column, value); }
  lte(column: string, value: unknown) { return this.filter("lte", column, value); }
  is(column: string, value: unknown) { return this.filter("is", column, value); }
  in(column: string, value: unknown[]) { return this.filter("in", column, value); }
  contains(column: string, value: unknown) { return this.filter("contains", column, value); }
  not(column: string, op: string, value: unknown) { this.spec.filters!.push({ op: "not", column, value, extra: op }); return this; }
  or(value: string) { this.spec.filters!.push({ op: "or", column: "", value }); return this; }
  order(column: string, options?: { ascending?: boolean; referencedTable?: string }) { this.spec.orders!.push({ column, ascending: options?.ascending !== false }); return this; }
  limit(value: number) { this.spec.limit = value; return this; }
  range(from: number, to: number) { this.spec.range = [from, to]; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybeSingle"; return this; }
  private filter(op: string, column: string, value: unknown) { this.spec.filters!.push({ op, column, value }); return this; }
  async execute(): Promise<Result> {
    const result = await request<any[]>("/api/data", this.spec);
    if ((this.mode === "single" || this.mode === "maybeSingle") && Array.isArray(result.data)) {
      return { ...result, data: result.data[0] ?? null };
    }
    return result;
  }
  then<TResult1 = Result, TResult2 = never>(onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export function createCloudflareClient() {
  return {
    from(table: string) { return new QueryBuilder(table); },
    rpc<T = any>(name: string, params: Record<string, unknown> = {}) { return request<T>("/api/data", { operation: "rpc", rpc: name, params }); },
    auth: {
      async getUser() { const result = await request<{ user: any }>("/api/auth/session", undefined, "GET"); return { data: { user: result.data?.user ?? null }, error: result.error }; },
      async signInWithPassword(values: { email: string; password: string }) {
        const password = await derivePasswordCredential(values.email, values.password);
        const result = await request("/api/auth/login", { email: values.email, password });
        return { data: result.data, error: result.error };
      },
      async signUp(values: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
        const result = await request<{ user: { id: string; email: string }; isFirstUser: boolean }>("/api/auth/register", {
          email: values.email,
          password: await derivePasswordCredential(values.email, values.password),
          fullName: values.options?.data?.full_name,
          phone: values.options?.data?.phone,
        });
        return { data: result.data, error: result.error };
      },
      async signOut() { const result = await request("/api/auth/logout", {}); return { error: result.error }; },
      async updateUser(values: { password?: string }) {
        if (!values.password) return { data: null, error: { message: "Yeni şifre gereklidir.", code: "PASSWORD_REQUIRED" } };
        const session = await request<{ user: { email?: string } | null }>("/api/auth/session", undefined, "GET");
        const email = session.data?.user?.email;
        if (!email) return { data: null, error: { message: "Oturum bulunamadı.", code: "SESSION_REQUIRED" } };
        const result = await request("/api/auth/password", { password: await derivePasswordCredential(email, values.password) });
        return { data: result.data, error: result.error };
      },
      async resetPasswordForEmail(email: string, _options?: unknown) { const result = await request("/api/auth/reset", { email }); return { data: result.data, error: result.error }; },
      async exchangeCodeForSession(_code: string) { return { data: null, error: null }; },
    },
    storage: {
      from(_bucket: string) {
        return {
          async upload(_path: string, _file: File, _options?: unknown) { return { data: null, error: { message: "Dosya yükleme için Cloudflare R2 bağlanmalıdır.", code: "R2_NOT_CONFIGURED" } }; },
          async createSignedUrl(path: string, _seconds: number) { return { data: { signedUrl: path }, error: null }; },
        };
      },
    },
  };
}
