import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createManualShoppingItem,
  deleteManualShoppingItem,
  getShoppingList,
  removeAlwaysAvailableIngredient,
  setAlwaysAvailableIngredient,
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
  removeAlwaysAvailableIngredient: vi.fn(),
  setAlwaysAvailableIngredient: vi.fn(),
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
  is_always_available: false,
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
    always_available: [],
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
    vi.mocked(setAlwaysAvailableIngredient).mockResolvedValue({
      is_low: false,
    });
    vi.mocked(removeAlwaysAvailableIngredient).mockResolvedValue();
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

  it("marks an ingredient as always available", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Immer da" }));

    await waitFor(() => {
      expect(setAlwaysAvailableIngredient).toHaveBeenCalledWith(1, false);
    });
  });

  it("offers always-available marking on checked items without changing the check", async () => {
    vi.mocked(getShoppingList).mockImplementation(async (weekStart) => ({
      ...shoppingList(weekStart, weekDates(weekStart).map(formatDateInput)),
      items: [{ ...item, checked: true }],
    }));
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByRole("checkbox", { name: "Mehl erledigt" }),
    ).toBeChecked();
    await user.click(await screen.findByRole("button", { name: "Immer da" }));

    expect(setAlwaysAvailableIngredient).toHaveBeenCalledWith(1, false);
    expect(updateShoppingItem).not.toHaveBeenCalled();
    expect(
      screen.getByRole("checkbox", { name: "Mehl erledigt" }),
    ).toBeChecked();
  });

  it("allows unmarking a low ingredient from the shopping list", async () => {
    vi.mocked(getShoppingList).mockImplementation(async (weekStart) => ({
      ...shoppingList(weekStart, weekDates(weekStart).map(formatDateInput)),
      items: [{ ...item, is_always_available: true }],
    }));
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("button", { name: "Entmarkieren" }),
    );

    await waitFor(() => {
      expect(removeAlwaysAvailableIngredient).toHaveBeenCalledWith(1);
    });
  });

  it("shows a collapsed always-available section with low and remove actions", async () => {
    vi.mocked(getShoppingList).mockImplementation(async (weekStart) => ({
      ...shoppingList(weekStart, weekDates(weekStart).map(formatDateInput)),
      always_available: [
        { ingredient_id: 2, name: "Salz", category: "Gewürze" },
      ],
    }));
    const user = userEvent.setup();
    renderPage();

    const summary = await screen.findByText("Immer da (1)");
    const details = summary.closest("details");
    expect(details).not.toHaveAttribute("open");
    await user.click(summary);
    await user.click(screen.getByRole("button", { name: "Fast leer" }));
    await waitFor(() => {
      expect(setAlwaysAvailableIngredient).toHaveBeenCalledWith(2, true);
    });
    await user.click(screen.getByRole("button", { name: "Entmarkieren" }));
    await waitFor(() => {
      expect(removeAlwaysAvailableIngredient).toHaveBeenCalledWith(2);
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
        {
          ...item,
          id: "ingredient:4",
          item_key: "ingredient:4",
          ingredient_id: 4,
          name: "Fast leer Pfeffer",
          is_always_available: true,
        },
      ],
      always_available: [
        { ingredient_id: 5, name: "Verstecktes Salz", category: "Gewürze" },
      ],
    }));
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Drucken" }));

    expect(print).toHaveBeenCalledOnce();
    const printSheet = document.querySelector(".shopping-print-sheet");
    expect(printSheet).toHaveTextContent("Küchenzentrale");
    expect(printSheet).toHaveTextContent(
      "Rezepte, Wochenplan, Einkauf und Vorrat",
    );
    expect(printSheet).toHaveTextContent("3 offene Positionen");
    expect(printSheet).toHaveTextContent("Mehl");
    expect(printSheet).toHaveTextContent("Manuell");
    expect(printSheet).toHaveTextContent("Fast leer Pfeffer");
    expect(printSheet).not.toHaveTextContent("Abgehakt");
    expect(printSheet).not.toHaveTextContent("Verstecktes Salz");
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
