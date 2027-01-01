import { describe, expect, it, vi } from "vitest";
import type { ShoppingListItem } from "../../types/shopping";
import {
  createShoppingListPdf,
  shareOrDownloadShoppingPdf,
} from "./shoppingPdf";

const item: ShoppingListItem = {
  id: "manual:1",
  item_key: "manual:1",
  ingredient_id: null,
  name: "Käse è î ½",
  amount: null,
  amount_text: "½ Packung",
  unit: null,
  category: "Kühlung",
  category_override: null,
  checked: false,
  manual: true,
  is_always_available: false,
  has_override: false,
  position: 0,
  sources: [],
};

describe("shopping PDF", () => {
  it("keeps Unicode item names and quantities in the generated PDF", async () => {
    const pdf = await createShoppingListPdf("2026-12-07", [item]);
    const bytes = await pdf.arrayBuffer();
    const text = new TextDecoder("windows-1252").decode(bytes);

    expect(text).toContain("Küchenzentrale");
    expect(text).toContain("Rezepte, Wochenplan, Einkauf und Vorrat");
    expect(text).toContain("Käse è î ½");
    expect(text).toContain("½ Packung");
  });

  it("includes a fast-low ingredient in the generated PDF", async () => {
    const pdf = await createShoppingListPdf("2026-12-07", [
      {
        ...item,
        id: "ingredient:2",
        item_key: "ingredient:2",
        ingredient_id: 2,
        name: "Fast leer Salz",
        amount_text: null,
        manual: false,
        is_always_available: true,
      },
    ]);
    const bytes = await pdf.arrayBuffer();
    const text = new TextDecoder("windows-1252").decode(bytes);

    expect(text).toContain("Fast leer Salz");
  });

  it("adds pages for long lists", async () => {
    const items = Array.from({ length: 60 }, (_, index) => ({
      ...item,
      id: `manual:${index}`,
      item_key: `manual:${index}`,
      name: `Artikel ${index + 1}`,
    }));
    const text = new TextDecoder("windows-1252").decode(
      await (await createShoppingListPdf("2026-12-07", items)).arrayBuffer(),
    );

    expect(text.match(/\/Type \/Page(?=\s|\/)/g)).toHaveLength(2);
  });

  it("shares the PDF when file sharing is supported", async () => {
    const canShare = vi.fn().mockReturnValue(true);
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { canShare, share });

    await shareOrDownloadShoppingPdf(new Blob(["pdf"]), "2026-12-07");

    expect(canShare).toHaveBeenCalledWith({
      files: [
        expect.objectContaining({ name: "einkaufsliste-2026-12-07.pdf" }),
      ],
    });
    expect(share).toHaveBeenCalledWith({
      files: [expect.objectContaining({ type: "application/pdf" })],
      title: "Einkaufsliste",
    });
    vi.unstubAllGlobals();
  });

  it("downloads the PDF when file sharing is unavailable", async () => {
    const createObjectURL = vi.fn().mockReturnValue("blob:shopping-list");
    const revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe("einkaufsliste-2026-12-07.pdf");
      });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("navigator", {});
    vi.useFakeTimers();

    await shareOrDownloadShoppingPdf(new Blob(["pdf"]), "2026-12-07");

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    await vi.runAllTimersAsync();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:shopping-list");
    vi.useRealTimers();
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});
