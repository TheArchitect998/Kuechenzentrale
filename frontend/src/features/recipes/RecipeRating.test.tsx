import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import RecipeRating from "./RecipeRating";

describe("RecipeRating", () => {
  it("supports choosing a rating with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn().mockResolvedValue(undefined);
    render(<RecipeRating rating={null} onChange={onChange} />);

    await user.tab();
    await user.tab();
    await user.tab();
    expect(
      screen.getByRole("button", { name: "3 Sterne bewerten" }),
    ).toHaveFocus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(3));
  });

  it("lets a user remove an existing rating", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn().mockResolvedValue(undefined);
    render(<RecipeRating rating={4} onChange={onChange} />);

    await user.click(
      screen.getByRole("button", { name: "Bewertung entfernen" }),
    );

    expect(onChange).toHaveBeenCalledWith(null);
  });
});
