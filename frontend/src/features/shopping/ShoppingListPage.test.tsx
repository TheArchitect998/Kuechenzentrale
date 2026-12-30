import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createManualShoppingItem,
  deleteManualShoppingItem,
  getShoppingList,
  updateManualShoppingItem,
  updateShoppingItem,
  updateShoppingSelection,
} from "../../api/shopping";
import { uploadTransfer } from "../../api/transfer";
import type { ShoppingList, ShoppingListItem } from "../../types/shopping";
import {
  formatDateInput,
  formatShortDayName,
  weekDates,
} from "../planning/week";
import ShoppingListPage from "./ShoppingListPage";

vi.mock("../../api/shopping", () => ({
  createManualShoppingItem: vi.fn(),
  deleteManualShoppingItem: vi.fn(),
  getShoppingList: vi.fn(),
  updateManualShoppingItem: vi.fn(),
  updateShoppingItem: vi.fn(),
  updateShoppingSelection: vi.fn(),
}));
vi.mock("../../api/transfer", () => ({
  downloadTransfer: vi.fn(),
  uploadTransfer: vi.fn(),
}));

const item: ShoppingListItem = {
  id: "ingredient:1:numeric:mass:g:",
  item_key: "ingredient:1:numeric:mass:g:",
  ingredient_id: 1,
  name: "Mehl",
  amount: "250.000",
  amount_text: null,
  unit: "g",
  category: "Vorrat",
  category_override: null,
  checked: false,
  manual: false,
  has_override: false,
  position: 0,
  sources: [
    {
      recipe_id: 7,
      recipe_title: "Pfannkuchen",
      planned_date: "2026-12-07",
      note: null,
    },
  ],
};

function shoppingList(weekStart: string, dates: string[]): ShoppingList {
  return {
    week_start: weekStart,
    selected_dates: dates,
    categories: ["Obst & Gemüse", "Kühlung", "Gewürze", "Vorrat", "Sonstiges"],
    items: [item],
  };
}

function renderPage() {
  return render(<ShoppingListPage />);
}

const savedSelections = new Map<string, string[]>();

describe("ShoppingListPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    savedSelections.clear();
    vi.mocked(getShoppingList).mockImplementation(async (weekStart) => {
      const dates =
        savedSelections.get(weekStart) ??
        weekDates(weekStart).map(formatDateInput);
      return shoppingList(weekStart, dates);
    });
    vi.mocked(updateShoppingSelection).mockImplementation(
      async (weekStart, dates) => {
        savedSelections.set(weekStart, dates);
        return dates;
      },
    );
    vi.mocked(updateShoppingItem).mockResolvedValue(item);
    vi.mocked(updateManualShoppingItem).mockResolvedValue(item);
    vi.mocked(createManualShoppingItem).mockResolvedValue(item);
    vi.mocked(deleteManualShoppingItem).mockResolvedValue();
  });

  it("adds a JSON shopping list to the selected week", async () => {
    vi.mocked(uploadTransfer).mockResolvedValue({ imported: 2 });
    const user = userEvent.setup();
    renderPage();
    const file = new File(["{}"], "einkauf.json", { type: "application/json" });
    await user.upload(await screen.findByLabelText("JSON importieren"), file);
    await waitFor(() =>
      expect(uploadTransfer).toHaveBeenCalledWith(
        expect.stringMatching(/^\/shopping\/\d{4}-\d{2}-\d{2}$/),
        file,
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "2 Positionen zur Einkaufsliste hinzugefügt",
    );
  });

  it("persists checking an ingredient", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("checkbox", { name: "Mehl erledigt" }),
    );

    await waitFor(() => {
      expect(updateShoppingItem).toHaveBeenCalledWith(expect.any(String), {
        item_key: item.item_key,
        checked: true,
      });
    });
  });

  it("prints only open items from the selected shopping list", async () => {
    vi.mocked(getShoppingList).mockImplementation(async (weekStart) => ({
      ...shoppingList(weekStart, weekDates(weekStart).map(formatDateInput)),
      items: [
        item,
        {
          ...item,
          id: "ingredient:2",
          item_key: "ingredient:2",
          name: "Abgehakt",
          checked: true,
        },
        {
          ...item,
          id: "manual:3",
          item_key: "manual:3",
          name: "Manuell",
          manual: true,
          amount_text: "½ Packung",
        },
      ],
    }));
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Drucken" }));

    expect(print).toHaveBeenCalledOnce();
    const printSheet = document.querySelector(".shopping-print-sheet");
    expect(printSheet).toHaveTextContent("2 offene Positionen");
    expect(printSheet).toHaveTextContent("Mehl");
    expect(printSheet).toHaveTextContent("Manuell");
    expect(printSheet).not.toHaveTextContent("Abgehakt");
    print.mockRestore();
  });

  it("offers and sorts the spices category", async () => {
    vi.mocked(getShoppingList).mockImplementation(async (weekStart) => ({
      ...shoppingList(weekStart, weekDates(weekStart).map(formatDateInput)),
      items: [
        item,
        {
          ...item,
          id: "ingredient:2",
          item_key: "ingredient:2",
          ingredient_id: 2,
          name: "Pfeffer",
          category: "Gewürze",
        },
      ],
    }));
    renderPage();
    const categorySelect = await screen.findByRole("combobox", {
      name: "Kategorie für Pfeffer",
    });
    expect(
      within(categorySelect).getByRole("option", { name: "Gewürze" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Gewürze", "Vorrat"]);
  });

  it("adds a manual item with a textual quantity", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByLabelText("Artikel"), "Küchenrolle");
    await user.type(screen.getByLabelText("Menge"), "2 Packungen");
    await user.click(screen.getByRole("button", { name: "Hinzufügen" }));

    await waitFor(() => {
      expect(createManualShoppingItem).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          name: "Küchenrolle",
          amount: null,
          amount_text: "2 Packungen",
        }),
      );
    });
  });

  it("persists the selected weekdays", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Wocheneinkauf" });
    const [weekStart] = vi.mocked(getShoppingList).mock.calls[0];
    const tuesday = weekDates(weekStart)[1];
    const tuesdayButton = within(
      screen.getByRole("region", { name: "Einkaufstage auswählen" }),
    )
      .getAllByRole("button")
      .find(
        (button) =>
          button.textContent ===
          `${formatShortDayName(tuesday)}${tuesday.getDate()}`,
      );
    expect(tuesdayButton).toBeDefined();

    await user.click(tuesdayButton!);

    await waitFor(() => {
      expect(updateShoppingSelection).toHaveBeenCalledWith(
        weekStart,
        weekDates(weekStart)
          .filter((day) => formatDateInput(day) !== formatDateInput(tuesday))
          .map(formatDateInput),
      );
    });
  });
});
