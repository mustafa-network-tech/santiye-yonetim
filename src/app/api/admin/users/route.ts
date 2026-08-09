import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * PLACEHOLDER: Şantiye Şefi'nin, Kullanıcı Yönetimi ekranından doğrudan yeni bir
 * Supabase Auth kullanıcısı oluşturması gerektiği senaryolar için (ör. e-posta
 * ile kendi kendine kayıt akışı yerine idari olarak kullanıcı açma).
 *
 * Supabase Auth kullanıcıları GÜVENLİ ŞEKİLDE yalnızca server-side, service role
 * key ile oluşturulabilir -- bu yüzden bu işlem client'tan DEĞİL, bu route
 * handler üzerinden yapılmalıdır.
 *
 * TODO: Üretime almadan önce:
 *   1) İsteği yapan kullanıcının gerçekten site_manager olduğunu doğrulayın
 *      (aşağıdaki kontrol bunun temel bir örneğidir).
 *   2) Rate limiting / input validasyonu (zod) ekleyin.
 *   3) Oluşturulan kullanıcı için activity_logs kaydı oluşturun.
 */
export async function POST(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 });
  }

  const { data: requesterProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", auth.user.id)
    .single();

  if (requesterProfile?.role !== "site_manager") {
    return NextResponse.json({ error: "Bu işlem için yetkiniz yok." }, { status: 403 });
  }

  const body = await request.json();
  const { email, firstName, lastName, phone, role } = body ?? {};

  if (!email || !firstName || !lastName || !phone || !role) {
    return NextResponse.json({ error: "Eksik alan(lar) var." }, { status: 400 });
  }

  const adminClient = createSupabaseAdminClient();
  const { data: created, error } = await adminClient.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { first_name: firstName, last_name: lastName, phone },
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // handle_new_user() trigger'ı profiles satırını otomatik oluşturur (approval_status=pending,
  // role=company_officer varsayımıyla). Burada istenen role/onay durumuna güncelliyoruz.
  await adminClient
    .from("profiles")
    .update({ role, approval_status: "approved", approved_by: auth.user.id, approved_at: new Date().toISOString() })
    .eq("id", created.user.id);

  return NextResponse.json({ success: true, userId: created.user.id });
}
