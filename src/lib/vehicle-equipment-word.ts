import type { Vehicle } from "@/types/domain";
import type { VehicleEquipmentItem } from "@/types/phase5";

/** Araca zimmetli ekipman listesini Word (docx) olarak indirir. */
export async function downloadVehicleEquipmentWord(vehicle: Vehicle, items: VehicleEquipmentItem[]) {
  const {
    AlignmentType,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

  const header = new TableRow({
    tableHeader: true,
    children: ["Sıra", "Kod", "Malzeme", "Miktar"].map(
      (text) =>
        new TableCell({
          children: [new Paragraph({ children: [new TextRun({ text, bold: true })] })],
        })
    ),
  });

  const rows = items.map(
    (item, index) =>
      new TableRow({
        children: [
          String(index + 1),
          item.materialCode || "—",
          item.materialName,
          Number(item.quantity).toLocaleString("tr-TR"),
        ].map((text) => new TableCell({ children: [new Paragraph(String(text))] })),
      })
  );

  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            text: "ŞANTİYE YÖNETİM SİSTEMİ",
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: "ARAÇ EKİPMAN LİSTESİ",
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            children: [new TextRun({ text: "Araç: ", bold: true }), new TextRun(vehicle.plate)],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: "Marka / Model: ", bold: true }),
              new TextRun(`${vehicle.brand ?? ""} ${vehicle.model ?? ""}`.trim() || "—"),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: "Rapor Tarihi: ", bold: true }),
              new TextRun(new Date().toLocaleDateString("tr-TR")),
            ],
          }),
          new Paragraph(""),
          items.length
            ? new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...rows] })
            : new Paragraph("Bu araca zimmetli ekipman bulunmuyor."),
          new Paragraph({
            text: `Toplam ${items.length} malzeme kalemi`,
            spacing: { before: 300 },
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(document);
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `Arac-Ekipman-Listesi-${vehicle.plate.replace(/\s+/g, "-")}.docx`;
  link.click();
  URL.revokeObjectURL(url);
}
