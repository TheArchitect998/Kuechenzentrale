import "@testing-library/jest-dom/vitest";
import {
  render as renderWithoutRouter,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { request } from "../../api/recipes";
import SessionGate from "./SessionGate";

vi.mock("../../api/recipes", () => ({
  request: vi.fn(),
  apiErrorFromResponse: vi.fn(),
}));

beforeEach(() => vi.resetAllMocks());

function render(ui: ReactElement) {
  return renderWithoutRouter(<MemoryRouter>{ui}</MemoryRouter>);
}

it("offers password managers a native login form", async () => {
  vi.mocked(request).mockResolvedValue({
    enabled: true,
    authenticated: false,
    role: null,
  });
  render(<SessionGate>{() => null}</SessionGate>);

  const username = await screen.findByLabelText("Benutzername");
  const password = screen.getByLabelText("Passwort");
  expect(username).toHaveAttribute("name", "username");
  expect(username).toHaveAttribute("autocomplete", "username");
  expect(password).toHaveAttribute("name", "password");
  expect(password).toHaveAttribute("autocomplete", "current-password");
  expect(username.closest("form")).toHaveAttribute("method", "post");
  expect(username.closest("form")).toContainElement(password);
});

it("keeps the existing app accessible when login is disabled", async () => {
  vi.mocked(request).mockResolvedValue({
    enabled: false,
    authenticated: true,
    role: "household",
  });
  render(
    <SessionGate>
      {(logoutButton) => (
        <>
          <header>{logoutButton}</header>
          <p>Rezepte</p>
        </>
      )}
    </SessionGate>,
  );
  expect(await screen.findByText("Rezepte")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Abmelden" }),
  ).not.toBeInTheDocument();
});

it("shows login until a household authenticates", async () => {
  vi.mocked(request)
    .mockResolvedValueOnce({ enabled: true, authenticated: false, role: null })
    .mockResolvedValueOnce({ role: "household" })
    .mockResolvedValueOnce({
      enabled: true,
      authenticated: true,
      role: "household",
    });
  const user = userEvent.setup();
  render(
    <SessionGate>
      {(logoutButton) => (
        <>
          <header>{logoutButton}</header>
          <p>Rezepte</p>
        </>
      )}
    </SessionGate>,
  );
  await user.type(await screen.findByLabelText("Benutzername"), "familie");
  await user.type(screen.getByLabelText("Passwort"), "sicheres passwort");
  await user.click(screen.getByRole("button", { name: "Anmelden" }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          username: "familie",
          password: "sicheres passwort",
        }),
      }),
    ),
  );
  expect(await screen.findByText("Rezepte")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
});

it("shows household management to administrators instead of household data", async () => {
  vi.mocked(request)
    .mockResolvedValueOnce({
      enabled: true,
      authenticated: true,
      role: "admin",
    })
    .mockResolvedValueOnce([
      { id: 1, name: "Standardhaushalt", username: null },
    ]);
  render(<SessionGate>{() => <p>Geheime Einkaufsdaten</p>}</SessionGate>);
  expect(await screen.findByText(/Standardhaushalt/)).toBeInTheDocument();
  expect(screen.queryByText("Geheime Einkaufsdaten")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Haushalt anlegen" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Abmelden" }).closest("header"),
  ).toContainElement(
    screen.getByRole("heading", { name: "Haushalte verwalten" }),
  );
});
