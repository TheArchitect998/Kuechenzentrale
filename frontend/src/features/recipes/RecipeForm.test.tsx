import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import RecipeForm from "./RecipeForm";

describe("RecipeForm", () => {
  it("requires a title, an ingredient, and a preparation step", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<RecipeForm submitLabel="Rezept speichern" onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Rezept speichern" }));

    expect(
      await screen.findByText("Bitte gib einen Rezeptnamen ein."),
    ).toBeInTheDocument();
    expect(screen.getByText("Bitte gib eine Zutat ein.")).toBeInTheDocument();
    expect(
      screen.getByText("Bitte beschreibe den Schritt."),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("lets the user add and remove ingredient and step rows", async () => {
    const user = userEvent.setup();
    render(<RecipeForm submitLabel="Rezept speichern" onSubmit={vi.fn()} />);

    await user.click(
      screen.getByRole("button", { name: "+ Zutat hinzufügen" }),
    );
    await user.click(
      screen.getByRole("button", { name: "+ Schritt hinzufügen" }),
    );

    expect(screen.getAllByRole("textbox", { name: /Zutat/ })).toHaveLength(2);
    expect(
      screen.getByRole("textbox", { name: "Schritt 2" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Zutat 2 entfernen" }));
    await user.click(
      screen.getByRole("button", { name: "Schritt 2 entfernen" }),
    );

    expect(screen.getAllByRole("textbox", { name: /Zutat/ })).toHaveLength(1);
    expect(
      screen.queryByRole("textbox", { name: "Schritt 2" }),
    ).not.toBeInTheDocument();
  });

  it("submits decimal amounts as exact text and splits category names", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<RecipeForm submitLabel="Rezept speichern" onSubmit={onSubmit} />);

    await user.type(
      screen.getByRole("textbox", { name: "Rezeptname" }),
      "Mehlbrot",
    );
    await user.type(screen.getByRole("textbox", { name: "Zutat" }), "Mehl");
    await user.type(
      screen.getAllByRole("textbox", { name: "Menge" })[0],
      "0,25",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Schritt 1" }),
      "Rühren.",
    );
    await user.type(
      screen.getByRole("textbox", { name: /Kategorien/ }),
      "Abendessen, Suppe",
    );
    await user.click(screen.getByRole("button", { name: "Rezept speichern" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Mehlbrot",
        ingredients: [
          {
            name: "Mehl",
            amount: "0.25",
            amount_text: null,
            unit: null,
            note: null,
          },
        ],
        steps: ["Rühren."],
        categories: ["Abendessen", "Suppe"],
      }),
    );
  });

  it("automatically adds a new ingredient row after the last row is filled", async () => {
    const user = userEvent.setup();
    render(<RecipeForm submitLabel="Rezept speichern" onSubmit={vi.fn()} />);

    const ingredientInput = screen.getByRole("textbox", { name: "Zutat" });
    await user.type(ingredientInput, "Mehl");

    const ingredientInputs = screen.getAllByRole("textbox", { name: /Zutat/ });
    expect(ingredientInputs).toHaveLength(2);
    expect(ingredientInputs[0]).toHaveValue("Mehl");
    expect(ingredientInputs[1]).toHaveValue("");
  });

  it("does not submit the automatically added empty ingredient row", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<RecipeForm submitLabel="Rezept speichern" onSubmit={onSubmit} />);

    await user.type(
      screen.getByRole("textbox", { name: "Rezeptname" }),
      "Mehlbrot",
    );
    await user.type(screen.getByRole("textbox", { name: "Zutat" }), "Mehl");
    await user.type(
      screen.getByRole("textbox", { name: "Schritt 1" }),
      "Rühren.",
    );
    await user.click(screen.getByRole("button", { name: "Rezept speichern" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        ingredients: [
          {
            name: "Mehl",
            amount: null,
            amount_text: null,
            unit: null,
            note: null,
          },
        ],
      }),
    );
  });
});
