import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPantryIngredient,
  getPantryIngredients,
  searchIngredientCatalog,
} from "../../api/pantry";
import type { PantryIngredient } from "../../api/pantry";
import {
  removeAlwaysAvailableIngredient,
  setAlwaysAvailableIngredient,
} from "../../api/shopping";
import PantryPage from "./PantryPage";

vi.mock("../../api/pantry", () => ({
  addPantryIngredient: vi.fn(),
  getPantryIngredients: vi.fn(),
  searchIngredientCatalog: vi.fn(),
}));
vi.mock("../../api/shopping", () => ({
  removeAlwaysAvailableIngredient: vi.fn(),
  setAlwaysAvailableIngredient: vi.fn(),
}));

const initialItems: PantryIngredient[] = [
  {
    ingredient_id: 3,
    name: "Zucker",
    category: "Vorrat",
    is_low: false,
    already_present: false,
  },
  {
    ingredient_id: 1,
    name: "Pfeffer",
    category: "Gewürze",
    is_low: true,
    already_present: false,
  },
  {
    ingredient_id: 2,
    name: "Salz",
    category: "Gewürze",
    is_low: false,
    already_present: false,
  },
];

let storedItems: PantryIngredient[];

describe("PantryPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storedItems = initialItems.map((item) => ({ ...item }));
    vi.mocked(getPantryIngredients).mockImplementation(async () =>
      storedItems.map((item) => ({ ...item })),
    );
    vi.mocked(searchIngredientCatalog).mockResolvedValue({ items: [] });
    vi.mocked(addPantryIngredient).mockImplementation(async (name) => {
      const existing = storedItems.find(
        (item) =>
          item.name.toLocaleLowerCase("de-DE") ===
          name.toLocaleLowerCase("de-DE"),
      );
      if (existing) return { ...existing, already_present: true };
      const added: PantryIngredient = {
        ingredient_id: 4,
        name,
        category: "Sonstiges",
        is_low: false,
        already_present: false,
      };
      storedItems = [...storedItems, added];
      return added;
    });
    vi.mocked(setAlwaysAvailableIngredient).mockImplementation(
      async (ingredientId, isLow) => {
        storedItems = storedItems.map((item) =>
          item.ingredient_id === ingredientId
            ? { ...item, is_low: isLow }
            : item,
        );
        return { is_low: isLow };
      },
    );
    vi.mocked(removeAlwaysAvailableIngredient).mockImplementation(
      async (ingredientId) => {
        storedItems = storedItems.filter(
          (item) => item.ingredient_id !== ingredientId,
        );
      },
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it("sorts by category and filters pantry entries", async () => {
    const user = userEvent.setup();
    render(<PantryPage />);

    expect(
      (await screen.findAllByRole("heading", { level: 3 })).map(
        (heading) => heading.textContent,
      ),
    ).toEqual(["Gewürze", "Vorrat"]);

    await user.type(
      screen.getByRole("searchbox", { name: "Vorrat durchsuchen" }),
      "pfeff",
    );

    expect(await screen.findByText("Pfeffer")).toBeInTheDocument();
    expect(screen.queryByText("Zucker")).not.toBeInTheDocument();
    expect(screen.queryByText("Salz")).not.toBeInTheDocument();
  });

  it("uses catalog suggestions and preserves an existing low status", async () => {
    vi.mocked(searchIngredientCatalog).mockResolvedValue({
      items: [{ id: 1, name: "Pfeffer" }],
    });
    vi.mocked(addPantryIngredient).mockResolvedValue({
      ...initialItems[1],
      already_present: true,
    });
    const user = userEvent.setup();
    render(<PantryPage />);

    await user.type(await screen.findByLabelText("Zutatenname"), "Pfeffer");
    const suggestion = await screen.findByRole("button", {
      name: /Pfeffer.*Bereits im Vorrat/,
    });
    await user.click(suggestion);

    expect(addPantryIngredient).toHaveBeenCalledWith("Pfeffer");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Pfeffer ist bereits im Vorrat; der Status bleibt unverändert.",
    );
    const pepper = screen.getByText("Pfeffer").closest("li");
    expect(pepper).toHaveTextContent("Fast leer");
  });

  it("adds a new standalone ingredient as present", async () => {
    storedItems = [];
    vi.mocked(addPantryIngredient).mockResolvedValue({
      ingredient_id: 8,
      name: "Kreuzkümmel",
      category: "Gewürze",
      is_low: false,
      already_present: false,
    });
    const user = userEvent.setup();
    render(<PantryPage />);

    await user.type(await screen.findByLabelText("Zutatenname"), "Kreuzkümmel");
    await user.click(screen.getByRole("button", { name: "Hinzufügen" }));

    await waitFor(() => {
      expect(addPantryIngredient).toHaveBeenCalledWith("Kreuzkümmel");
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Kreuzkümmel wurde zum Vorrat hinzugefügt.",
    );
  });

  it("toggles low status and removes only the pantry entry", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    render(<PantryPage />);

    await user.click(
      await screen.findByRole("button", { name: "Fast leer: Zucker" }),
    );
    await waitFor(() => {
      expect(setAlwaysAvailableIngredient).toHaveBeenCalledWith(3, true);
    });
    await user.click(
      await screen.findByRole("button", { name: "Wieder aufgefüllt: Zucker" }),
    );
    await waitFor(() => {
      expect(setAlwaysAvailableIngredient).toHaveBeenCalledWith(3, false);
    });

    await user.click(
      screen.getByRole("button", {
        name: "Zucker aus dem Vorrat entfernen",
      }),
    );
    expect(window.confirm).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(removeAlwaysAvailableIngredient).toHaveBeenCalledWith(3);
    });
    expect(screen.queryByText("Zucker")).not.toBeInTheDocument();
  });
});
