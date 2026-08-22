"use client";

import { useEffect, useState } from "react";
import { BellRing, Check, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { notesService } from "@/services/notes.service";
import type { NoteRecipientUser, SharedNote } from "@/types/phase3";

export default function NotlarPage() {
  const { profile } = useAuth();
  const [notes, setNotes] = useState<SharedNote[]>([]);
  const [users, setUsers] = useState<NoteRecipientUser[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [targetAt, setTargetAt] = useState("");
  const [reminderAt, setReminderAt] = useState("");
  const [recipients, setRecipients] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [noteRows, userRows] = await Promise.all([
        notesService.list(),
        notesService.listRecipientUsers(),
      ]);
      setNotes(noteRows);
      setUsers(userRows);
    } catch (error) {
      toast.error("Notlar yüklenemedi", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function updateTarget(value: string) {
    setTargetAt(value);
    if (!value) return setReminderAt("");
    const reminder = new Date(new Date(value).getTime() - 86_400_000);
    setReminderAt(new Date(reminder.getTime() - reminder.getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  }

  async function createNote() {
    if (title.trim().length < 2 || content.trim().length < 2) return toast.error("Başlık ve not içeriği zorunludur");
    if (targetAt && (!reminderAt || new Date(reminderAt) >= new Date(targetAt) || recipients.size === 0)) {
      return toast.error("Hatırlatma hedef tarihten önce olmalı ve en az bir alıcı seçilmelidir");
    }
    try {
      await notesService.create({
        title: title.trim(),
        content: content.trim(),
        target_at: targetAt ? new Date(targetAt).toISOString() : null,
        reminder_at: reminderAt ? new Date(reminderAt).toISOString() : null,
        recipient_ids: [...recipients],
      });
      setOpen(false);
      setTitle(""); setContent(""); setTargetAt(""); setReminderAt(""); setRecipients(new Set());
      toast.success("Not eklendi");
      await load();
    } catch (error) {
      toast.error("Not eklenemedi", { description: (error as Error).message });
    }
  }

  async function markRead(noteId: string, eventType: "reminder" | "target") {
    try {
      await notesService.markRead(noteId, eventType);
      await load();
    } catch {
      toast.error("Okundu bilgisi güncellenemedi");
    }
  }

  async function remove(noteId: string) {
    if (!window.confirm("Bu not silinsin mi?")) return;
    try {
      await notesService.remove(noteId);
      setNotes((rows) => rows.filter((row) => row.id !== noteId));
      toast.success("Not silindi");
    } catch {
      toast.error("Not silinemedi");
    }
  }

  return <div>
    <PageHeader title="Paylaşılan Notlar" description="Kullanıcı seçmeli notlar ve vadesi gelen bildirimler" actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Not Ekle</Button>} />
    {loading && <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Yükleniyor...</CardContent></Card>}
    <div className="grid gap-4 lg:grid-cols-2">{notes.map((note) => {
      const recipient = note.recipients.some((row) => row.user_id === profile?.id);
      const reminderDue = Boolean(recipient && note.reminder_at && new Date(note.reminder_at) <= new Date() && !note.current_user_reminder_read_at);
      const targetDue = Boolean(recipient && note.target_at && new Date(note.target_at) <= new Date() && !note.current_user_target_read_at);
      return <Card key={note.id} className={reminderDue || targetDue ? "border-warning bg-warning/5" : ""}>
        <CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2">{(reminderDue || targetDue) && <BellRing className="h-4 w-4 text-warning" />}{note.title}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{note.author_name} · {new Date(note.created_at).toLocaleString("tr-TR")}</p></div>{note.created_by === profile?.id && <Button size="icon" variant="ghost" onClick={() => remove(note.id)}><Trash2 className="h-4 w-4" /></Button>}</div></CardHeader>
        <CardContent className="space-y-3"><p className="whitespace-pre-wrap text-sm">{note.content}</p>{note.target_at && <div className="rounded-md bg-muted p-3 text-xs"><p>Hedef: {new Date(note.target_at).toLocaleString("tr-TR")}</p><p>Hatırlatma: {note.reminder_at ? new Date(note.reminder_at).toLocaleString("tr-TR") : "—"}</p></div>}<div className="flex flex-wrap gap-1">{note.recipients.map((row) => <Badge key={row.user_id} variant="secondary">{row.full_name}</Badge>)}</div><div className="flex flex-wrap gap-2">{reminderDue && <Button size="sm" onClick={() => markRead(note.id, "reminder")}><Check className="h-4 w-4" /> Hatırlatma Okundu</Button>}{targetDue && <Button size="sm" onClick={() => markRead(note.id, "target")}><Check className="h-4 w-4" /> Hedef Okundu</Button>}</div></CardContent>
      </Card>;
    })}</div>
    {!loading && notes.length === 0 && <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Henüz paylaşılan not yok.</CardContent></Card>}

    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Yeni Paylaşılan Not</DialogTitle></DialogHeader><div className="space-y-4">
      <Field label="Başlık"><Input maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <Field label="Not"><Textarea rows={5} maxLength={5000} value={content} onChange={(event) => setContent(event.target.value)} /></Field>
      <Field label="Hedef Tarih ve Saat (isteğe bağlı)"><Input type="datetime-local" value={targetAt} onChange={(event) => updateTarget(event.target.value)} /></Field>
      {targetAt && <><Field label="Hatırlatma Tarih ve Saati"><Input type="datetime-local" max={targetAt} value={reminderAt} onChange={(event) => setReminderAt(event.target.value)} /></Field><div><Label>Alıcılar</Label><div className="mt-2 grid gap-2 sm:grid-cols-2">{users.map((user) => <Button key={user.id} type="button" variant={recipients.has(user.id) ? "default" : "outline"} className="h-auto justify-start whitespace-normal p-3 text-left" onClick={() => setRecipients((current) => { const next = new Set(current); next.has(user.id) ? next.delete(user.id) : next.add(user.id); return next; })}>{user.full_name || user.email}</Button>)}</div></div></>}
      <Button className="w-full" onClick={createNote}>Notu Kaydet</Button>
    </div></DialogContent></Dialog>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
