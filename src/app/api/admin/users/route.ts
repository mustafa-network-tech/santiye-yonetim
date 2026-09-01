import { NextRequest, NextResponse } from "next/server";
import { getDatabase, getSessionUser, hashPassword } from "@/lib/cloudflare/server";

export async function POST(request: NextRequest) {
  const requester = await getSessionUser();
  if (!requester) return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 });
  if (requester.role !== "site_chief") return NextResponse.json({ error: "Bu işlem için yetkiniz yok." }, { status: 403 });
  const { email, firstName, lastName, role, password } = await request.json() as Record<string, string>;
  if (!email || !firstName || !lastName || !role) return NextResponse.json({ error: "Eksik alan(lar) var." }, { status: 400 });
  const generatedPassword = password || crypto.randomUUID() + "Aa1!";
  const credentials = await hashPassword(generatedPassword);
  const id = crypto.randomUUID();
  try {
    const db = await getDatabase();
    await db.prepare("INSERT INTO app_users(id,email,password_hash,password_salt,full_name,role,is_approved,approved_by,approved_at) VALUES(?,?,?,?,?,?,1,?,CURRENT_TIMESTAMP)")
      .bind(id, String(email).trim().toLowerCase(), credentials.hash, credentials.salt, `${firstName} ${lastName}`.trim(), role, requester.id).run();
    return NextResponse.json({ success: true, userId: id, temporaryPassword: password ? undefined : generatedPassword });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Kullanıcı oluşturulamadı" }, { status: 400 });
  }
}
