"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Package, Search, ArrowDownCircle, ArrowUpCircle, History } from "lucide-react";
import { toast } from "sonner";
import { useForm, Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { inventoryService } from "@/services/inventory.service";
import { Material, MATERIAL_UNIT_LABELS, StockMovement } from "@/types/domain";
import { MaterialCategory, MATERIAL_CATEGORY_LABELS } from "@/types/phase5";
import { useAuth } from "@/hooks/use-auth";
import { formatDateTime } from "@/lib/utils";

interface MaterialFormValues {
  materialCode: string; materialName: string; category: string; unit: Material["unit"];
  materialCategory: MaterialCategory;
  stockQuantity: number; minimumStock: number; warehouseLocation: string | null; notes: string | null;
}

const emptyValues: MaterialFormValues = {
  materialCode: "", materialName: "", category: "", unit: "adet", materialCategory: "stock",
  stockQuantity: 0, minimumStock: 0, warehouseLocation: null, notes: null,
};

function MaterialForm({ defaultValues, onSubmit, onCancel, isEdit }: {
  defaultValues: MaterialFormValues; onSubmit: (v: MaterialFormValues) => Promise<void>; onCancel: () => void; isEdit?: boolean;
}) {
  const { register, handleSubmit, control, formState: { isSubmitting } } = useForm<MaterialFormValues>({ defaultValues });
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Malzeme Kodu</Label><Input {...register("materialCode", { required: true })} /></div>
        <div className="space-y-1.5">
          <Label>Birim</Label>
          <Controller control={control} name="unit" render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(MATERIAL_UNIT_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </div>
      </div>
      <div className="space-y-1.5"><Label>Malzeme Adı</Label><Input {...register("materialName", { required: true })} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Malzeme Türü</Label>
          <Controller control={control} name="materialCategory" render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange} disabled={isEdit}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(MATERIAL_CATEGORY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          )} />
          <p className="text-xs text-muted-foreground">Ekipman kalemleri stok giriş/çıkışına girmez; yalnız zimmetlenir.</p>
        </div>
        <div className="space-y-1.5"><Label>Depo Konumu</Label><Input {...register("warehouseLocation")} /></div>
      </div>
      <div className="space-y-1.5"><Label>Kategori</Label><Input {...register("category")} /></div>
      <div className="grid grid-cols-2 gap-3">
        {!isEdit && (
          <div className="space-y-1.5"><Label>Başlangıç Stoğu</Label><Input type="number" {...register("stockQuantity", { valueAsNumber: true })} /></div>
        )}
        <div className="space-y-1.5"><Label>Minimum Stok</Label><Input type="number" {...register("minimumStock", { valueAsNumber: true })} /></div>
      </div>
      <div className="space-y-1.5"><Label>Not</Label><Textarea rows={2} {...register("notes")} /></div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Kaydet"}</Button>
      </DialogFooter>
    </form>
  );
}

function StockMovementForm({ material, type, onSubmit, onCancel }: {
  material: Material; type: "in" | "out" | "adjustment"; onSubmit: (quantity: number, description: string) => Promise<void>; onCancel: () => void;
}) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<{ quantity: number; description: string }>({
    defaultValues: { quantity: 0, description: "" },
  });
  const titles = { in: "Stok Girişi", out: "Stok Çıkışı", adjustment: "Stok Düzeltme" };
  return (
    <form onSubmit={handleSubmit((v) => onSubmit(v.quantity, v.description))} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{material.materialName}</span> — Mevcut stok:{" "}
        <span className="font-medium text-foreground">{material.stockQuantity} {MATERIAL_UNIT_LABELS[material.unit]}</span>
      </p>
      <div className="space-y-1.5">
        <Label>{type === "adjustment" ? "Yeni Stok Miktarı" : "Miktar"}</Label>
        <Input type="number" step="any" min={type === "adjustment" ? 0 : 0.001} {...register("quantity", { required: true, valueAsNumber: true })} />
      </div>
      <div className="space-y-1.5">
        <Label>{type === "out" ? "Kullanım Yeri (zorunlu)" : "Açıklama"}</Label>
        <Textarea rows={2} {...register("description", { required: type === "out", minLength: type === "out" ? 2 : 0 })} placeholder={type === "out" ? "Ör. Çanakkale Merkez FTTH sevkiyatı" : "Ör. tedarikçi teslimatı..."} />
        {type === "out" && <p className="text-xs text-muted-foreground">Stok çıkışında kullanım yeri zorunludur.</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : titles[type]}</Button>
      </DialogFooter>
    </form>
  );
}

export default function StokPage() {
  const { profile } = useAuth();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Material | null>(null);
  const [movementDialog, setMovementDialog] = useState<{ material: Material; type: "in" | "out" | "adjustment" } | null>(null);
  const [historyDialog, setHistoryDialog] = useState<Material | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  async function load() {
    setLoading(true);
    try { setMaterials(await inventoryService.listAllMaterials()); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  const filtered = useMemo(
    () => materials.filter((m) => !search || `${m.materialName} ${m.materialCode} ${m.category}`.toLowerCase().includes(search.toLowerCase())),
    [materials, search]
  );
  const stockItems = useMemo(() => filtered.filter((m) => (m.materialCategory ?? "stock") === "stock"), [filtered]);
  const equipmentItems = useMemo(() => filtered.filter((m) => m.materialCategory === "equipment"), [filtered]);

  async function handleCreate(v: MaterialFormValues) {
    try {
      await inventoryService.createMaterial(v, { category: v.materialCategory });
      toast.success(v.materialCategory === "equipment" ? "Ekipman kalemi eklendi." : "Malzeme eklendi.");
      setCreateOpen(false);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Malzeme eklenemedi.");
    }
  }
  async function handleUpdate(v: MaterialFormValues) {
    if (!selected) return;
    try { await inventoryService.updateMaterial(selected.id, v); toast.success("Malzeme güncellendi."); setSelected(null); load(); }
    catch { toast.error("Güncelleme başarısız."); }
  }
  async function handleMovement(quantity: number, description: string) {
    if (!movementDialog || !profile) return;
    try {
      await inventoryService.recordStockMovement({
        materialId: movementDialog.material.id, type: movementDialog.type, quantity, description, userId: profile.id,
      });
      toast.success("Stok hareketi kaydedildi.");
      setMovementDialog(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "İşlem başarısız.");
    }
  }
  async function openHistory(m: Material) {
    setHistoryDialog(m);
    setMovements(await inventoryService.listStockMovements(m.id));
  }

  /** Ekipman kalemleri stok giriş/çıkış/düzeltme aksiyonlarını göstermez. */
  function renderTable(list: Material[], category: MaterialCategory) {
    if (loading) return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>;
    if (list.length === 0) {
      return (
        <EmptyState
          icon={Package}
          title={category === "equipment" ? "Ekipman kalemi bulunamadı" : "Malzeme bulunamadı"}
          description={category === "equipment" ? "Ekipman kalemleri stok hareketine girmez, yalnız zimmet akışında kullanılır." : undefined}
        />
      );
    }
    return (
      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kod</TableHead><TableHead>Malzeme Adı</TableHead><TableHead>Kategori</TableHead>
              <TableHead>{category === "equipment" ? "Depodaki Miktar" : "Stok"}</TableHead>
              <TableHead>Min. Stok</TableHead><TableHead>Konum</TableHead><TableHead className="w-52"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((m) => {
              const critical = m.stockQuantity < m.minimumStock;
              return (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.materialCode}</TableCell>
                  <TableCell>{m.materialName}</TableCell>
                  <TableCell className="text-muted-foreground">{m.category}</TableCell>
                  <TableCell>
                    <Badge variant={critical ? "destructive" : "secondary"}>
                      {m.stockQuantity} {MATERIAL_UNIT_LABELS[m.unit]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{m.minimumStock} {MATERIAL_UNIT_LABELS[m.unit]}</TableCell>
                  <TableCell className="text-muted-foreground">{m.warehouseLocation ?? "-"}</TableCell>
                  <TableCell>
                    <div className="flex gap-1 flex-wrap">
                      {category === "stock" && (
                        <>
                          <PermissionGate permission="inventory.stock_in">
                            <Button size="sm" variant="ghost" onClick={() => setMovementDialog({ material: m, type: "in" })}>
                              <ArrowDownCircle className="h-3.5 w-3.5 text-success" /> Giriş
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="inventory.stock_out">
                            <Button size="sm" variant="ghost" onClick={() => setMovementDialog({ material: m, type: "out" })}>
                              <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" /> Çıkış
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="inventory.update">
                            <Button size="sm" variant="ghost" onClick={() => setMovementDialog({ material: m, type: "adjustment" })}>
                              Düzelt
                            </Button>
                          </PermissionGate>
                        </>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => openHistory(m)}>
                        <History className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Malzeme / Stok"
        description="Depo stok seviyeleri ve hareketleri"
        actions={
          <PermissionGate permission="inventory.create">
            <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Malzeme Ekle</Button>
          </PermissionGate>
        }
      />

      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Malzeme adı, kod veya kategori ara..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Stok ({stockItems.length})</TabsTrigger>
          <TabsTrigger value="equipment">Ekipman / Zimmet ({equipmentItems.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="stock">{renderTable(stockItems, "stock")}</TabsContent>
        <TabsContent value="equipment">{renderTable(equipmentItems, "equipment")}</TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Yeni Malzeme Ekle</DialogTitle></DialogHeader>
          <MaterialForm defaultValues={emptyValues} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!movementDialog} onOpenChange={(o) => !o && setMovementDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{movementDialog?.type === "in" ? "Stok Girişi" : movementDialog?.type === "out" ? "Stok Çıkışı" : "Stok Düzeltme"}</DialogTitle></DialogHeader>
          {movementDialog && (
            <StockMovementForm material={movementDialog.material} type={movementDialog.type} onSubmit={handleMovement} onCancel={() => setMovementDialog(null)} />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyDialog} onOpenChange={(o) => !o && setHistoryDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{historyDialog?.materialName} — Hareket Geçmişi</DialogTitle></DialogHeader>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {movements.length === 0 && <p className="text-sm text-muted-foreground">Hareket kaydı yok.</p>}
            {movements.map((mv) => (
              <div key={mv.id} className="flex items-center justify-between border-b pb-2 text-sm">
                <div>
                  <Badge variant={mv.type === "in" ? "success" : mv.type === "out" ? "destructive" : "secondary"}>
                    {mv.type === "in" ? "Giriş" : mv.type === "out" ? "Çıkış" : "Düzeltme"}
                  </Badge>
                  <p className="text-xs text-muted-foreground mt-1">{mv.description}</p>
                </div>
                <div className="text-right">
                  <p className="text-foreground font-medium">{mv.previousQuantity} → {mv.newQuantity}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(mv.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
