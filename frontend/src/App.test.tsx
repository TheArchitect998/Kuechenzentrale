import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { request } from "./api/recipes";
import App from "./App";
import { SESSION_CHANGE_KEY } from "./features/auth/useSession";

vi.mock("./api/recipes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/recipes")>()),
  request: vi.fn(),
}));

const household = {
  enabled: true,
  authenticated: true,
  role: "household",
  household_name: "Familie Muster",
  expires_in: 3600,
};
const anonymous = { enabled: true, authenticated: false, role: null };

let session: object;

beforeEach(() => {
  vi.resetAllMocks();
  session = household;
  vi.mocked(request).mockImplementation(async (path: string) => {
    if (path === "/auth/session") return session;
    if (path === "/auth/login") {
      session = household;
      return {};
    }
    if (path === "/auth/households") return [];
    if (path.startsWith("/meal-plan")) return { entries: [] };
    if (path.startsWith("/shopping-lists/")) return { items: [] };
    return [{ ingredient_id: 1, name: "Geheimsalz", is_low: true }];
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Location() {
  return <output aria-label="Adresse">{useLocation().pathname}</output>;
}

function renderApp(path = "/") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Location />
    </MemoryRouter>,
  );
}

const address = () => screen.getByRole("status", { name: "Adresse" });

async function expectLockedHome() {
  expect(await screen.findByRole("button", { name: "Anmelden" })).toBeVisible();
  expect(address()).toHaveTextContent(/^\/$/);
  expect(screen.queryByText("Geheimsalz")).not.toBeInTheDocument();
  expect(screen.queryByText(/Familie Muster/)).not.toBeInTheDocument();
}

it("shows the household in the header, then leaves all data on logout", async () => {
  const fetchMock = vi.fn(async () => {
    session = anonymous;
    return { ok: true };
  });
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  renderApp();

  const button = await screen.findByRole("button", { name: "Abmelden" });
  const header = button.closest("header")!;
  expect(header).toContainElement(screen.getByText("DEIN ALLTAGSBEGLEITER"));
  expect(screen.getByText("v1.0.0 · TheArchitect998")).toBeInTheDocument();
  expect(within(header).getByText("Familie Muster")).toBeInTheDocument();
  await screen.findByText("Geheimsalz");
  await user.click(screen.getByRole("link", { name: /Zum Vorrat/ }));
  expect(address()).toHaveTextContent("/vorrat");

  await user.click(screen.getByRole("button", { name: "Abmelden" }));

  expect(fetchMock).toHaveBeenCalledWith(
    "/api/auth/logout",
    expect.objectContaining({ method: "POST" }),
  );
  await expectLockedHome();
  expect(localStorage.getItem(SESSION_CHANGE_KEY)).not.toBeNull();
});

it("lands on the home page after login, even from a deep link", async () => {
  session = anonymous;
  const user = userEvent.setup();
  renderApp("/einkauf");

  await user.type(await screen.findByLabelText("Benutzername"), "familie");
  await user.type(screen.getByLabelText("Passwort"), "sicheres passwort");
  await user.click(screen.getByRole("button", { name: "Anmelden" }));

  expect(
    await screen.findByRole("heading", { name: "Willkommen, Familie Muster" }),
  ).toBeInTheDocument();
  expect(address()).toHaveTextContent(/^\/$/);
});

it.each([
  [
    "a request reports an expired session",
    () => window.dispatchEvent(new Event("auth-required")),
  ],
  [
    "another tab logs out",
    () =>
      window.dispatchEvent(
        new StorageEvent("storage", { key: SESSION_CHANGE_KEY }),
      ),
  ],
])("removes household data when %s", async (_label, trigger) => {
  renderApp("/vorrat");
  await screen.findByText("Geheimsalz");

  session = anonymous;
  act(() => void trigger());

  await expectLockedHome();
});

it("removes household data when the session runs out on an idle page", async () => {
  vi.useFakeTimers();
  renderApp("/vorrat");
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByText("Geheimsalz")).toBeInTheDocument();

  session = anonymous;
  await act(() => vi.advanceTimersByTimeAsync(3600_000));

  expect(screen.getByRole("button", { name: "Anmelden" })).toBeVisible();
  expect(screen.queryByText("Geheimsalz")).not.toBeInTheDocument();
  expect(address()).toHaveTextContent(/^\/$/);
});

it("rechecks a revoked session when the tab becomes visible again", async () => {
  renderApp("/vorrat");
  await screen.findByText("Geheimsalz");

  session = anonymous;
  act(() => void document.dispatchEvent(new Event("visibilitychange")));

  await expectLockedHome();
});

it("keeps no household data in the browser's back cache", async () => {
  renderApp("/vorrat");
  await screen.findByText("Geheimsalz");

  act(
    () =>
      void window.dispatchEvent(
        new PageTransitionEvent("pagehide", { persisted: true }),
      ),
  );
  expect(screen.queryByText("Geheimsalz")).not.toBeInTheDocument();
  expect(screen.queryByText("Familie Muster")).not.toBeInTheDocument();

  session = anonymous;
  act(
    () =>
      void window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      ),
  );
  expect(await screen.findByRole("button", { name: "Anmelden" })).toBeVisible();
});

it("shows an administrator neither a household name nor household blocks", async () => {
  session = {
    enabled: true,
    authenticated: true,
    role: "admin",
    household_name: null,
  };
  renderApp();

  expect(
    await screen.findByRole("heading", { name: "Haushalte verwalten" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("article")).not.toBeInTheDocument();
  expect(screen.queryByText(/Willkommen/)).not.toBeInTheDocument();
  expect(vi.mocked(request).mock.calls.map(([path]) => path)).not.toContain(
    "/ingredients/always-available",
  );
});

it("greets without a name when login is disabled", async () => {
  session = {
    enabled: false,
    authenticated: true,
    role: "household",
    household_name: null,
  };
  renderApp();

  expect(
    await screen.findByRole("heading", { name: "Willkommen" }),
  ).toBeInTheDocument();
  expect(await screen.findByText("Geheimsalz")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Abmelden" }),
  ).not.toBeInTheDocument();
  const navigation = screen.getByRole("navigation", {
    name: "Hauptnavigation",
  });
  expect(
    within(navigation).getByRole("link", { name: /Einkauf/ }),
  ).toHaveAttribute("href", "/einkauf");
  expect(
    within(navigation).getByRole("link", { name: /Vorrat/ }),
  ).toHaveAttribute("href", "/vorrat");
});
