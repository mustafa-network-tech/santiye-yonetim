"use client";

import { useEffect, useState } from "react";
import { Check, KeyRound, LockKeyhole, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { createCloudflareClient } from "@/lib/cloudflare/client";
import { notesService, type PrivateNote, type SharedNote } from "@/services/notes.service";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

export default function NotlarPage() {
  const [notes, setNotes] = useState<SharedNote[]>([]);
  const [title, setTitle] = useState("");
  const [noteDate, setNoteDate] = useState(today());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    try { setNotes(await notesService.list()); }
    catch (error) { toast.error("Notlar yÃ¼klenemedi", { description: (error as Error).message }); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (title.trim().length < 2 || !noteDate) return toast.error("Not ve tarih zorunludur");
    try {
      if (editingId) await notesService.update(editingId, { title, noteDate });
      else await notesService.create({ title, noteDate });
      setTitle(""); setNoteDate(today()); setEditingId(null);
      await load();
      toast.success(editingId ? "Not gÃ¼ncellendi" : "Not eklendi");
    } catch (error) { toast.error("Not kaydedilemedi", { description: (error as Error).message }); }
  }

  async function remove(id: string) {
    if (!window.confirm("Bu not silinsin mi?")) return;
    try { await notesService.remove(id); setNotes((rows) => rows.filter((row) => row.id !== id)); }
    catch (error) { toast.error("Not silinemedi", { description: (error as Error).message }); }
  }

  return <div>
    <PageHeader title="Notlar" description="Tarihli ortak notlar ve yalnÄ±zca size gÃ¶rÃ¼nen ÅŸifre korumalÄ± Ã¶zel notlar" />
    <Tabs defaultValue="shared">
      <TabsList><TabsTrigger value="shared">Ortak Notlar</TabsTrigger><TabsTrigger value="private">Ã–nemli ve Gizli Notlar</TabsTrigger></TabsList>
      <TabsContent value="shared" className="space-y-4">
        <Card><CardContent className="pt-6"><form onSubmit={save} className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <div><Label htmlFor="note-title">Not</Label><Input id="note-title" maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="KÄ±sa not..." /></div>
          <div><Label htmlFor="note-date">Tarih</Label><Input id="note-date" type="date" value={noteDate} onChange={(event) => setNoteDate(event.target.value)} /></div>
          <div className="flex items-end gap-2"><Button type="submit">{editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{editingId ? "GÃ¼ncelle" : "Ekle"}</Button>{editingId && <Button type="button" variant="ghost" size="icon" onClick={() => { setEditingId(null); setTitle(""); setNoteDate(today()); }}><X className="h-4 w-4" /></Button>}</div>
        </form></CardContent></Card>
        {loading ? <Card><CardContent className="py-10 text-center text-muted-foreground">YÃ¼kleniyor...</CardContent></Card> : notes.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">HenÃ¼z not yok.</CardContent></Card> : <div className="grid gap-3 lg:grid-cols-2">{notes.map((note) => <Card key={note.id}><CardContent className="flex items-start gap-3 pt-5"><div className="min-w-0 flex-1"><p className="font-medium">{note.title}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(note.note_date + "T00:00:00").toLocaleDateString("tr-TR")} Â· {note.author_name}</p></div><Button variant="ghost" size="icon" onClick={() => { setEditingId(note.id); setTitle(note.title); setNoteDate(note.note_date); }}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => void remove(note.id)}><Trash2 className="h-4 w-4" /></Button></CardContent></Card>)}</div>}
      </TabsContent>
      <TabsContent value="private"><PrivateNotes /></TabsContent>
    </Tabs>
  </div>;
}

function PrivateNotes() {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [notes, setNotes] = useState<PrivateNote[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    try {
      const cloudflare = createCloudflareClient();
      const { data: { user } } = await cloudflare.auth.getUser();
      if (!user?.email) throw new Error("KullanÄ±cÄ± e-postasÄ± bulunamadÄ±");
      const { error } = await cloudflare.auth.signInWithPassword({ email: user.email, password });
      if (error) throw error;
      setNotes(await notesService.listPrivate()); setPassword(""); setUnlocked(true);
    } catch { toast.error("Åifre doÄŸrulanamadÄ±"); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (title.trim().length < 2) return toast.error("BaÅŸlÄ±k en az 2 karakter olmalÄ±dÄ±r");
    try {
      if (editingId) await notesService.updatePrivate(editingId, { title, content });
      else await notesService.createPrivate({ title, content });
      setNotes(await notesService.listPrivate()); setEditingId(null); setTitle(""); setContent("");
      toast.success("Gizli not kaydedildi");
    } catch (error) { toast.error("Not kaydedilemedi", { description: (error as Error).message }); }
  }
  async function remove(id: string) {
    if (!window.confirm("Bu gizli not kalÄ±cÄ± olarak silinsin mi?")) return;
    try { await notesService.removePrivate(id); setNotes((rows) => rows.filter((row) => row.id !== id)); }
    catch (error) { toast.error("Not silinemedi", { description: (error as Error).message }); }
  }
  if (!unlocked) return <Card><CardContent className="mx-auto max-w-sm py-10"><form onSubmit={unlock} className="space-y-4 text-center"><KeyRound className="mx-auto h-9 w-9 text-amber-600" /><p className="text-sm text-muted-foreground">Ã–zel notlarÄ±nÄ±zÄ± aÃ§mak iÃ§in mevcut ÅŸifrenizi doÄŸrulayÄ±n.</p><Input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="KullanÄ±cÄ± ÅŸifresi" /><Button className="w-full" disabled={!password}><LockKeyhole className="h-4 w-4" />Gizli NotlarÄ± AÃ§</Button></form></CardContent></Card>;
  return <div className="grid gap-4 lg:grid-cols-[360px_1fr]"><Card><CardContent className="pt-6"><form onSubmit={save} className="space-y-3"><div><Label>BaÅŸlÄ±k</Label><Input maxLength={150} value={title} onChange={(event) => setTitle(event.target.value)} /></div><div><Label>Ä°Ã§erik</Label><Textarea rows={6} maxLength={5000} value={content} onChange={(event) => setContent(event.target.value)} /></div><Button className="w-full">{editingId ? "GÃ¼ncelle" : "Gizli Not Ekle"}</Button>{editingId && <Button type="button" variant="ghost" className="w-full" onClick={() => { setEditingId(null); setTitle(""); setContent(""); }}>DÃ¼zenlemeyi iptal et</Button>}</form></CardContent></Card><div className="space-y-3">{notes.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">HenÃ¼z gizli not yok.</CardContent></Card> : notes.map((note) => <Card key={note.id}><CardContent className="pt-5"><div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="font-semibold">{note.title}</p><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{note.content}</p></div><Button variant="ghost" size="icon" onClick={() => { setEditingId(note.id); setTitle(note.title); setContent(note.content); }}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => void remove(note.id)}><Trash2 className="h-4 w-4" /></Button></div></CardContent></Card>)}</div></div>;
}


