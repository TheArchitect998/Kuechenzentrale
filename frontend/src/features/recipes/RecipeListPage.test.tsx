import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listRecipeLabels, listRecipes, rateRecipe } from "../../api/recipes";
import type { RecipeDetail, RecipeSummary } from "../../types/recipe";
import RecipeListPage from "./RecipeListPage";

vi.mock("../../api/recipes", () => ({
  listRecipeLabels: vi.fn(),
  listRecipes: vi.fn(),
  rateRecipe: vi.fn(),
}));

const recipe: RecipeSummary = {
  id: 8,
  title: "Gemüsesuppe",
  description: "Schnell und einfach",
  base_servings: 4,
  preparation_minutes: 10,
  cooking_minutes: 20,
  rating: null,
  is_favorite: false,
  last_cooked_at: null,
  has_image: false,
  categories: [],
  tags: [],
  ingredient_names: ["Karotten"],
  is_archived: false,
  version: 1,
  updated_at: "2026-12-10T00:00:00Z",
};

function recipeDetail(rating: number | null): RecipeDetail {
  return {
    ...recipe,
    rating,
    source_url: null,
    ingredients: [],
    steps: [],
    created_at: "2026-12-10T00:00:00Z",
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <RecipeListPage />
    </MemoryRouter>,
  );
}

describe("RecipeListPage ratings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listRecipeLabels).mockResolvedValue([]);
    vi.mocked(listRecipes).mockResolvedValue({
      items: [recipe],
      total: 1,
      page: 1,
      page_size: 24,
    });
    vi.mocked(rateRecipe).mockResolvedValue(recipeDetail(4));
  });

  it("shows a keyboard-accessible rating control and saves changes", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("button", { name: "4 Sterne bewerten" }),
    );

    await waitFor(() => expect(rateRecipe).toHaveBeenCalledWith(8, 4));
    expect(
      screen.getByRole("group", { name: "Bewertung: 4 von 5 Sternen" }),
    ).toBeInTheDocument();
  });

  it("sends rating filters and always sorts unreviewed recipes last", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Gemüsesuppe" });

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Bewertung" }),
      "unrated",
    );
    await waitFor(() =>
      expect(listRecipes).toHaveBeenLastCalledWith(
        "",
        1,
        "",
        "",
        expect.any(AbortSignal),
        24,
        false,
        "unrated",
        "updated",
        "desc",
        false,
      ),
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sortierung" }),
      "rating-asc",
    );
    await waitFor(() =>
      expect(listRecipes).toHaveBeenLastCalledWith(
        "",
        1,
        "",
        "",
        expect.any(AbortSignal),
        24,
        false,
        "unrated",
        "rating",
        "asc",
        false,
      ),
    );
  });

  it("requests favorite recipes ordered by the last cooking time", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Gemüsesuppe" });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Favoriten" }),
      "yes",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sortierung" }),
      "last_cooked",
    );
    await waitFor(() =>
      expect(listRecipes).toHaveBeenLastCalledWith(
        "",
        1,
        "",
        "",
        expect.any(AbortSignal),
        24,
        false,
        undefined,
        "last_cooked",
        "desc",
        true,
      ),
    );
  });
});
