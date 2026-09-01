import { createCloudflareClient } from "@/lib/cloudflare/client";

export interface SharedNote { id: string; title: string; note_date: string; created_by: string | null; created_at: string; updated_at: string; author_name: string; }
export interface PrivateNote { id: string; user_id: string; title: string; content: string; created_at: string; updated_at: string; }

export const notesService = {
  async list(): Promise<SharedNote[]> {
    const { data, error } = await createCloudflareClient().rpc("get_shared_notes");
    if (error) throw error;
    return (data ?? []) as SharedNote[];
  },
  async create(payload: { title: string; noteDate: string }): Promise<void> {
    const { error } = await createCloudflareClient().rpc("create_shared_note", { p_title: payload.title.trim(), p_note_date: payload.noteDate });
    if (error) throw error;
  },
  async update(id: string, payload: { title: string; noteDate: string }): Promise<void> {
    const { error } = await createCloudflareClient().rpc("update_shared_note", { p_note_id: id, p_title: payload.title.trim(), p_note_date: payload.noteDate });
    if (error) throw error;
  },
  async remove(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("shared_notes").delete().eq("id", id);
    if (error) throw error;
  },
  async listPrivate(): Promise<PrivateNote[]> {
    const { data, error } = await createCloudflareClient().from("private_notes").select("*").order("updated_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PrivateNote[];
  },
  async createPrivate(payload: { title: string; content: string }): Promise<void> {
    const cloudflare = createCloudflareClient();
    const { data: { user } } = await cloudflare.auth.getUser();
    if (!user) throw new Error("Oturum bulunamadÄ±");
    const { error } = await cloudflare.from("private_notes").insert({ user_id: user.id, title: payload.title.trim(), content: payload.content.trim() });
    if (error) throw error;
  },
  async updatePrivate(id: string, payload: { title: string; content: string }): Promise<void> {
    const { error } = await createCloudflareClient().from("private_notes").update({ title: payload.title.trim(), content: payload.content.trim() }).eq("id", id);
    if (error) throw error;
  },
  async removePrivate(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("private_notes").delete().eq("id", id);
    if (error) throw error;
  },
};


