import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  archiveRecipe,
  getRecipe,
  rateRecipe,
  restoreRecipe,
} from "../../api/recipes";
import type { RecipeDetail } from "../../types/recipe";
import RecipeDetailPage from "./RecipeDetailPage";

vi.mock("../../api/recipes", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  archiveRecipe: vi.fn(),
  getRecipe: vi.fn(),
  rateRecipe: vi.fn(),
  restoreRecipe: vi.fn(),
}));

const recipe: RecipeDetail = {
  id: 8,
  title: "Gemüsesuppe",
  description: null,
  base_servings: 4,
  preparation_minutes: 10,
  cooking_minutes: 20,
  rating: null,
  categories: [],
  tags: [],
  ingredient_names: ["Karotten"],
  is_archived: false,
  version: 1,
  updated_at: "2026-12-10T00:00:00Z",
  source_url: null,
  ingredients: [],
  steps: [],
  created_at: "2026-12-10T00:00:00Z",
};

describe("RecipeDetailPage ratings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRecipe).mockResolvedValue(recipe);
    vi.mocked(rateRecipe).mockResolvedValue({ ...recipe, rating: 5 });
    vi.mocked(archiveRecipe).mockResolvedValue();
    vi.mocked(restoreRecipe).mockResolvedValue(recipe);
  });

  it("displays and updates the recipe rating", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/rezepte/8"]}>
        <Routes>
          <Route path="/rezepte/:recipeId" element={<RecipeDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(
      await screen.findByRole("button", { name: "5 Sterne bewerten" }),
    );

    await waitFor(() => expect(rateRecipe).toHaveBeenCalledWith(8, 5));
    expect(
      screen.getByRole("group", { name: "Bewertung: 5 von 5 Sternen" }),
    ).toBeInTheDocument();
  });
});
