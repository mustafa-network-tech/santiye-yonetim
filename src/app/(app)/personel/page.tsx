"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { PersonnelListTab } from "@/modules/personnel/components/personnel-list-tab";
import { TeamsListTab } from "@/modules/teams/components/teams-list-tab";

export default function PersonelPage() {
  return (
    <div>
      <PageHeader title="Personel" description="Personel ve ekip bilgilerini yönetin" />
      <Tabs defaultValue="personnel">
        <TabsList>
          <TabsTrigger value="personnel">Personel</TabsTrigger>
          <TabsTrigger value="teams">Ekipler</TabsTrigger>
        </TabsList>
        <TabsContent value="personnel"><PersonnelListTab /></TabsContent>
        <TabsContent value="teams"><TeamsListTab /></TabsContent>
      </Tabs>
    </div>
  );
}
