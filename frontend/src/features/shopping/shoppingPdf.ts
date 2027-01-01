import type { ShoppingListItem } from "../../types/shopping";
import { downloadBlob } from "../../utils/downloadBlob";
import { formatAmount } from "../../utils/formatAmount";
import { formatWeekRange } from "../planning/week";

const pageWidth = 210;
const pageHeight = 297;
const margin = 14;
const contentWidth = pageWidth - margin * 2;
const bottom = pageHeight - margin;

export function shoppingItemQuantity(item: ShoppingListItem): string {
  const amount =
    item.amount !== null ? formatAmount(item.amount) : (item.amount_text ?? "");
  return [amount, item.unit].filter(Boolean).join(" ");
}

export async function createShoppingListPdf(
  weekStart: string,
  items: ShoppingListItem[],
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const groups = items.reduce<Record<string, ShoppingListItem[]>>(
    (result, item) => {
      (result[item.category] ??= []).push(item);
      return result;
    },
    {},
  );
  const categories = Object.entries(groups).sort(([left], [right]) =>
    left.localeCompare(right, "de"),
  );
  let y = margin;

  function drawHeader() {
    pdf.setTextColor(37, 44, 37);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text("Küchenzentrale", margin, y + 4);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(90, 99, 86);
    pdf.text("Rezepte, Wochenplan, Einkauf und Vorrat", margin, y + 9);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.setTextColor(37, 44, 37);
    pdf.text("Einkaufsliste", margin, y + 17);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(90, 99, 86);
    pdf.text(`Woche ${formatWeekRange(weekStart)}`, margin, y + 24);
    pdf.text(
      `${items.length} offene ${items.length === 1 ? "Position" : "Positionen"}`,
      margin,
      y + 30,
    );
    y += 39;
  }

  function addPage() {
    pdf.addPage("a4", "portrait");
    y = margin;
    drawHeader();
  }

  drawHeader();
  for (const [category, categoryItems] of categories) {
    if (y + 16 > bottom) {
      addPage();
    }

    pdf.setFillColor(232, 239, 226);
    pdf.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(62, 91, 56);
    pdf.text(category, margin + 3, y + 5.5, { maxWidth: contentWidth - 6 });
    y += 12;

    for (const item of categoryItems) {
      const nameLines = pdf.splitTextToSize(item.name, contentWidth - 43);
      const quantity = shoppingItemQuantity(item);
      const quantityLines = quantity ? pdf.splitTextToSize(quantity, 40) : [];
      const rowHeight = Math.max(
        7,
        nameLines.length * 4.5 + 2,
        quantityLines.length * 4.5 + 2,
      );
      if (y + rowHeight > bottom) {
        addPage();
        pdf.setFillColor(232, 239, 226);
        pdf.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, "F");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(62, 91, 56);
        pdf.text(category, margin + 3, y + 5.5, {
          maxWidth: contentWidth - 6,
        });
        y += 12;
      }

      pdf.setDrawColor(127, 145, 117);
      pdf.setLineWidth(0.35);
      pdf.rect(margin + 1, y + 1, 4, 4);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(37, 44, 37);
      pdf.text(nameLines, margin + 9, y + 4.3);

      if (quantityLines.length > 0) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(80, 89, 76);
        pdf.text(quantityLines, pageWidth - margin, y + 4.3, {
          align: "right",
        });
      }
      y += rowHeight;
    }
    y += 3;
  }

  return pdf.output("blob");
}

export async function shareOrDownloadShoppingPdf(
  pdf: Blob,
  weekStart: string,
): Promise<void> {
  const file = new File([pdf], `einkaufsliste-${weekStart}.pdf`, {
    type: "application/pdf",
  });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "Einkaufsliste" });
    return;
  }

  downloadBlob(pdf, file.name);
}
