"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { searchService } from "@/services/search.service";
import type { SearchResult } from "@/types/phase3";

const labels: Record<SearchResult["kind"], string> = {
  project: "Proje",
  personnel: "Personel",
  work_plan: "İş Planı",
};

export default function AramaPage() {
  const { can } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const scopes = {
    projects: can("projects.view"),
    personnel: can("personnel.view"),
    workPlans: can("work_plans.view"),
  };
  const scopeLabels = [
    scopes.projects ? "Projeler" : null,
    scopes.personnel ? "Personel" : null,
    scopes.workPlans ? "İş Planları" : null,
  ].filter(Boolean).join(", ");

  async function search() {
    if (query.trim().length < 2) return;
    setLoading(true);
    try {
      setResults(await searchService.search(query, scopes));
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  return <div>
    <PageHeader title="Global Arama" description={scopeLabels ? `Yetkiniz olan alanlarda arayın: ${scopeLabels}` : "Arama yapabileceğiniz bir modül yetkiniz bulunmuyor"} />
    <Card><CardContent className="pt-6">
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="En az 2 karakter yazın..." />
        <Button type="submit" disabled={loading || query.trim().length < 2 || !scopeLabels}><Search className="h-4 w-4" /> Ara</Button>
      </form>
      <div className="mt-5 overflow-auto"><Table><TableHeader><TableRow><TableHead>Tür</TableHead><TableHead>Sonuç</TableHead><TableHead>Detay</TableHead><TableHead /></TableRow></TableHeader><TableBody>
        {results.map((result) => <TableRow key={`${result.kind}-${result.id}`}><TableCell>{labels[result.kind]}</TableCell><TableCell className="font-medium">{result.title}</TableCell><TableCell>{result.subtitle}</TableCell><TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link href={result.href}>Aç</Link></Button></TableCell></TableRow>)}
      </TableBody></Table></div>
      {searched && results.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Eşleşen kayıt bulunamadı.</p>}
    </CardContent></Card>
  </div>;
}
