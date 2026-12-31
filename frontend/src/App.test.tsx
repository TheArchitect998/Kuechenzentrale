import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { request } from "./api/recipes";
import App from "./App";

vi.mock("./api/recipes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/recipes")>()),
  request: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

it("places the household logout button in the shared page header", async () => {
  vi.mocked(request)
    .mockResolvedValueOnce({
      enabled: true,
      authenticated: true,
      role: "household",
    })
    .mockResolvedValueOnce({
      enabled: true,
      authenticated: false,
      role: null,
    });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );

  const button = await screen.findByRole("button", { name: "Abmelden" });
  expect(button.closest("header")).toContainElement(
    screen.getByText("DEIN ALLTAGSBEGLEITER"),
  );
  await user.click(button);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/auth/logout",
    expect.objectContaining({ method: "POST" }),
  );
  expect(await screen.findByRole("button", { name: "Anmelden" })).toBeVisible();
});
