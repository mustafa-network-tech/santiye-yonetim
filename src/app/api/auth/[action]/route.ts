import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDatabase, getSessionUser, hashPassword, randomToken, sha256, verifyPassword } from "@/lib/cloudflare/server";

const SESSION_SECONDS = 60 * 60 * 24 * 7;

export async function GET(_request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action !== "session") return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  const user = await getSessionUser();
  return NextResponse.json({ data: { user } });
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  const body = await request.json().catch(() => ({})) as Record<string, string>;
  const db = await getDatabase();
  if (action === "register") {
    const email = body.email?.trim().toLocaleLowerCase("tr");
    const fullName = body.fullName?.trim();
    const phone = body.phone?.trim();
    if (!email || !fullName || fullName.length < 3 || !phone || !body.password || body.password.length < 8) {
      return NextResponse.json({ error: "Ad soyad, telefon, geçerli e-posta ve en az 8 karakter şifre gereklidir" }, { status: 400 });
    }
    const password = await hashPassword(body.password);
    const id = crypto.randomUUID();
    const userCount = await db.prepare("SELECT COUNT(*) AS count FROM app_users").first<{ count: number }>();
    const isFirstUser = Number(userCount?.count ?? 0) === 0;
    try {
      await db.prepare("INSERT INTO app_users(id,email,password_hash,password_salt,full_name,phone,role,is_approved,approved_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .bind(id, email, password.hash, password.salt, fullName, phone, isFirstUser ? "site_chief" : "pending", isFirstUser ? 1 : 0, isFirstUser ? new Date().toISOString() : null).run();
    } catch (error) {
      console.error("Kullanıcı kaydı oluşturulamadı", error);
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("UNIQUE") || message.includes("app_users.email")) {
        return NextResponse.json({ error: "Bu e-posta zaten kayıtlı." }, { status: 409 });
      }
      return NextResponse.json({ error: "Kayıt oluşturulamadı. Lütfen tekrar deneyin.", code: "REGISTER_FAILED" }, { status: 500 });
    }
    const payload = { data: { user: { id, email }, isFirstUser } };
    if (!isFirstUser) return NextResponse.json(payload);
    const token = randomToken();
    await db.prepare("INSERT INTO app_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+7 days'))")
      .bind(crypto.randomUUID(), id, await sha256(token)).run();
    const response = NextResponse.json(payload);
    response.cookies.set("santiye_session", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
    return response;
  }
  if (action === "login") {
    const user = await db.prepare("SELECT * FROM app_users WHERE email=?").bind(body.email?.trim().toLocaleLowerCase("tr")).first<Record<string, any>>();
    if (!user || !(await verifyPassword(body.password ?? "", user.password_salt, user.password_hash))) return NextResponse.json({ error: "E-posta veya şifre hatalı" }, { status: 401 });
    const token = randomToken();
    await db.prepare("INSERT INTO app_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+7 days'))").bind(crypto.randomUUID(), user.id, await sha256(token)).run();
    const response = NextResponse.json({ data: { user: { id: user.id, email: user.email } } });
    response.cookies.set("santiye_session", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
    return response;
  }
  if (action === "logout") {
    const cookieStore = await cookies();
    const token = cookieStore.get("santiye_session")?.value;
    if (token) await db.prepare("DELETE FROM app_sessions WHERE token_hash=?").bind(await sha256(token)).run();
    const response = NextResponse.json({ data: true });
    response.cookies.set("santiye_session", "", { httpOnly: true, path: "/", maxAge: 0 });
    return response;
  }
  if (action === "password") {
    const user = await getSessionUser();
    if (!user || !body.password || body.password.length < 8) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
    const password = await hashPassword(body.password);
    await db.prepare("UPDATE app_users SET password_hash=?,password_salt=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(password.hash, password.salt, user.id).run();
    return NextResponse.json({ data: true });
  }
  if (action === "reset") return NextResponse.json({ data: true });
  return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
}
