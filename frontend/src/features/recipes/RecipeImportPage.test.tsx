import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { importRecipePdf } from "../../api/recipes";
import RecipeImportPage from "./RecipeImportPage";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock("react-router-dom", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router-dom")>();
  return { ...original, useNavigate: () => navigate };
});

vi.mock("../../api/recipes", () => ({
  importRecipePdf: vi.fn(),
}));

describe("RecipeImportPage", () => {
  it("uploads a PDF and continues to the editable preview", async () => {
    const preview = {
      title: "Suppe",
      description: "Import",
      base_servings: 2,
      preparation_minutes: 5,
      cooking_minutes: 20,
      ingredients: [],
      steps: ["Kochen."],
      used_ocr: false,
      page_count: 1,
    };
    vi.mocked(importRecipePdf).mockResolvedValue(preview);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RecipeImportPage />
      </MemoryRouter>,
    );

    await user.upload(
      screen.getByLabelText(/PDF-Datei/),
      new File(["%PDF"], "suppe.pdf", { type: "application/pdf" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Vorschau erstellen" }),
    );

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith("/rezepte/neu", {
        state: { importedRecipe: preview },
      }),
    );
  });
});
