import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  archiveRecipe,
  deleteRecipeImage,
  favoriteRecipe,
  getRecipe,
  markRecipeCooked,
  rateRecipe,
  restoreRecipe,
  uploadRecipeImage,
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
  deleteRecipeImage: vi.fn(),
  favoriteRecipe: vi.fn(),
  getRecipe: vi.fn(),
  markRecipeCooked: vi.fn(),
  rateRecipe: vi.fn(),
  restoreRecipe: vi.fn(),
  uploadRecipeImage: vi.fn(),
}));

const recipe: RecipeDetail = {
  id: 8,
  title: "Gemüsesuppe",
  description: null,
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
    vi.mocked(favoriteRecipe).mockResolvedValue({
      ...recipe,
      is_favorite: true,
    });
    vi.mocked(markRecipeCooked).mockResolvedValue({
      ...recipe,
      is_favorite: true,
      last_cooked_at: "2026-12-10T12:00:00Z",
    });
    vi.mocked(uploadRecipeImage).mockResolvedValue({
      ...recipe,
      has_image: true,
    });
    vi.mocked(deleteRecipeImage).mockResolvedValue(recipe);
  });

  it("saves favorites, cooking and recipe images", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/rezepte/8"]}>
        <Routes>
          <Route path="/rezepte/:recipeId" element={<RecipeDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(
      await screen.findByRole("button", { name: "Als Favorit markieren" }),
    );
    expect(favoriteRecipe).toHaveBeenCalledWith(8, true);
    expect(
      await screen.findByRole("button", { name: "Favorit entfernen" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(
      screen.getByRole("button", { name: "Als gekocht markieren" }),
    );
    expect(markRecipeCooked).toHaveBeenCalledWith(8);
    expect(
      await screen.findByText(/Zuletzt gekocht: 10.12.2026/),
    ).toBeInTheDocument();

    const image = new File(["image"], "suppe.png", { type: "image/png" });
    await user.upload(screen.getByLabelText(/Bild hinzufügen/), image);
    expect(uploadRecipeImage).toHaveBeenCalledWith(8, image);
    expect(
      await screen.findByRole("img", { name: "Bild von Gemüsesuppe" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bild entfernen" }));
    expect(deleteRecipeImage).toHaveBeenCalledWith(8);
    await waitFor(() =>
      expect(
        screen.queryByRole("img", { name: "Bild von Gemüsesuppe" }),
      ).not.toBeInTheDocument(),
    );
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

  it("opens the recipe print view", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/rezepte/8"]}>
        <Routes>
          <Route path="/rezepte/:recipeId" element={<RecipeDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(
      await screen.findByRole("button", { name: "Rezept drucken" }),
    );
    expect(print).toHaveBeenCalledOnce();
    expect(screen.getByText("Küchenzentrale")).toBeInTheDocument();
    expect(
      screen.getByText("Rezepte, Wochenplan, Einkauf und Vorrat"),
    ).toBeInTheDocument();
    print.mockRestore();
  });
});
