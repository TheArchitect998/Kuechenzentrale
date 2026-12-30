import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { uploadTransfer } from "../../api/transfer";
import RecipeTransferPage from "./RecipeTransferPage";

vi.mock("../../api/transfer", () => ({ uploadTransfer: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
});

it("previews recipes and imports only the selected entries", async () => {
  vi.mocked(uploadTransfer)
    .mockResolvedValueOnce({
      items: [
        {
          index: 0,
          title: "Suppe",
          description: null,
          ingredient_count: 2,
          duplicate: true,
        },
        {
          index: 1,
          title: "Salat",
          description: null,
          ingredient_count: 3,
          duplicate: false,
        },
      ],
    })
    .mockResolvedValueOnce({ imported: 2 });
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <RecipeTransferPage />
    </MemoryRouter>,
  );
  const file = new File(["{}"], "rezepte.json", { type: "application/json" });
  await user.upload(screen.getByLabelText(/JSON-Datei/), file);
  await user.click(screen.getByRole("button", { name: "Vorschau erstellen" }));
  const duplicate = await screen.findByRole("checkbox", { name: /Suppe/ });
  expect(duplicate).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Salat/ })).toBeChecked();
  await user.click(duplicate);
  await user.click(
    screen.getByRole("button", { name: "Ausgewählte Rezepte importieren" }),
  );
  await waitFor(() =>
    expect(uploadTransfer).toHaveBeenLastCalledWith(
      "/recipes/import",
      file,
      [1, 0],
    ),
  );
  expect(await screen.findByRole("status")).toHaveTextContent(
    "2 Rezepte importiert",
  );
});
