import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMealPlanEntry,
  deleteMealPlanEntry,
  getMealPlan,
  updateMealPlanEntry,
} from "../../api/mealPlan";
import { listRecipes } from "../../api/recipes";
import type { MealPlanEntry, MealPlanWeek } from "../../types/mealPlan";
import MealPlanPage from "./MealPlanPage";
import { formatDateInput, mondayOf, shiftWeek, weekDates } from "./week";

vi.mock("../../api/mealPlan", () => ({
  createMealPlanEntry: vi.fn(),
  deleteMealPlanEntry: vi.fn(),
  getMealPlan: vi.fn(),
  updateMealPlanEntry: vi.fn(),
}));

vi.mock("../../api/recipes", () => ({
  listRecipes: vi.fn(),
}));

const recipe = {
  id: 7,
  title: "Gemüsesuppe",
  description: null,
  base_servings: 4,
  preparation_minutes: 10,
  cooking_minutes: 20,
  rating: null,
  categories: [],
  tags: [],
  ingredient_names: ["Karotten"],
  is_favorite: false,
  last_cooked_at: null,
  has_image: false,
  is_archived: false,
  version: 1,
  updated_at: "2026-12-10T00:00:00Z",
};

function emptyWeek(weekStart: string): MealPlanWeek {
  return {
    week_start: weekStart,
    week_end: formatDateInput(weekDates(weekStart)[6]),
    entries: [],
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <MealPlanPage />
    </MemoryRouter>,
  );
}

describe("MealPlanPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getMealPlan).mockImplementation(async (weekStart) =>
      emptyWeek(weekStart),
    );
    vi.mocked(listRecipes).mockResolvedValue({
      items: [recipe],
      total: 1,
      page: 1,
      page_size: 100,
    });
    vi.mocked(createMealPlanEntry).mockResolvedValue({} as MealPlanEntry);
    vi.mocked(updateMealPlanEntry).mockResolvedValue({} as MealPlanEntry);
    vi.mocked(deleteMealPlanEntry).mockResolvedValue();
  });

  it("switches between complete Monday-based weeks", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Wochenplan" });
    const initialWeek = vi.mocked(getMealPlan).mock.calls[0][0];

    await user.click(screen.getByRole("button", { name: "Nächste Woche" }));

    await waitFor(() => {
      expect(getMealPlan).toHaveBeenLastCalledWith(
        shiftWeek(initialWeek, 1),
        expect.any(AbortSignal),
      );
    });
    expect(
      screen.getAllByRole("button", { name: /Rezept hinzufügen/ }),
    ).toHaveLength(28);
  });

  it("adds a recipe to a meal with a chosen serving count", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Wochenplan" });
    const initialWeek = vi.mocked(getMealPlan).mock.calls[0][0];
    await user.click(
      screen.getAllByRole("button", { name: /Rezept hinzufügen/ })[0],
    );
    await user.selectOptions(
      await screen.findByRole("combobox", { name: "Rezept" }),
      "7",
    );
    await user.clear(screen.getByRole("spinbutton", { name: "Portionen" }));
    await user.type(screen.getByRole("spinbutton", { name: "Portionen" }), "3");
    await user.click(screen.getByRole("button", { name: "Einplanen" }));

    await waitFor(() => {
      expect(createMealPlanEntry).toHaveBeenCalledWith({
        recipe_id: 7,
        planned_date: initialWeek,
        meal_type: "breakfast",
        course: null,
        planned_servings: 3,
        notes: null,
      });
    });
  });

  it("adds a course to the afternoon meal", async () => {
    const user = userEvent.setup();
    renderPage();
    const buttons = await screen.findAllByRole("button", {
      name: /Rezept hinzufügen/,
    });
    await user.click(buttons[2]);
    await user.selectOptions(
      await screen.findByRole("combobox", { name: "Rezept" }),
      "7",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Gang (optional)" }),
      "dessert",
    );
    await user.click(screen.getByRole("button", { name: "Einplanen" }));
    await waitFor(() => {
      expect(createMealPlanEntry).toHaveBeenCalledWith(
        expect.objectContaining({ meal_type: "afternoon", course: "dessert" }),
      );
    });
  });

  it("saves a direct serving-count change for an existing entry", async () => {
    const user = userEvent.setup();
    const weekStart = formatDateInput(mondayOf(new Date()));
    vi.mocked(getMealPlan).mockResolvedValue({
      ...emptyWeek(weekStart),
      entries: [
        {
          id: 13,
          recipe_id: 7,
          recipe_title: "Gemüsesuppe",
          recipe_base_servings: 4,
          recipe_is_archived: false,
          planned_date: weekStart,
          meal_type: "breakfast",
          course: "side",
          planned_servings: 4,
          notes: null,
          ingredients: [
            {
              name: "Karotten",
              amount: "250.500",
              amount_text: null,
              unit: "g",
              note: null,
              position: 0,
            },
          ],
        },
      ],
    });
    renderPage();
    const servings = await screen.findByRole("spinbutton", {
      name: "Portionen für Gemüsesuppe",
    });

    await user.clear(servings);
    await user.type(servings, "2");
    fireEvent.blur(servings);

    await waitFor(() => {
      expect(updateMealPlanEntry).toHaveBeenCalledWith(13, {
        recipe_id: 7,
        planned_date: weekStart,
        meal_type: "breakfast",
        course: "side",
        planned_servings: 2,
        notes: null,
      });
    });
  });

  it("shows and edits an existing course", async () => {
    const user = userEvent.setup();
    const weekStart = formatDateInput(mondayOf(new Date()));
    vi.mocked(getMealPlan).mockResolvedValue({
      ...emptyWeek(weekStart),
      entries: [
        {
          id: 13,
          recipe_id: 7,
          recipe_title: "Gemüsesuppe",
          recipe_base_servings: 4,
          recipe_is_archived: false,
          planned_date: weekStart,
          meal_type: "lunch",
          course: "starter",
          planned_servings: 4,
          notes: null,
          ingredients: [],
        },
      ],
    });
    renderPage();
    expect(await screen.findByText("Vorspeise")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bearbeiten" }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Gang (optional)" }),
      "main",
    );
    await user.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() => {
      expect(updateMealPlanEntry).toHaveBeenCalledWith(
        13,
        expect.objectContaining({ course: "main", planned_servings: 4 }),
      );
    });
  });
});
