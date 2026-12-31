import { render, screen, within } from "@testing-library/react";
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

it("links to shopping and pantry from home and the shared navigation", async () => {
  vi.mocked(request).mockResolvedValueOnce({
    enabled: false,
    authenticated: false,
    role: null,
  });
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );

  const navigation = await screen.findByRole("navigation", {
    name: "Hauptnavigation",
  });
  expect(
    within(navigation).getByRole("link", { name: /Einkauf/ }),
  ).toHaveAttribute("href", "/einkauf");
  expect(
    within(navigation).getByRole("link", { name: /Vorrat/ }),
  ).toHaveAttribute("href", "/vorrat");
  expect(screen.getByRole("link", { name: /Dein Einkauf/ })).toHaveAttribute(
    "href",
    "/einkauf",
  );
  expect(screen.getByRole("link", { name: /Dein Vorrat/ })).toHaveAttribute(
    "href",
    "/vorrat",
  );
});
