import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { request } from "../../api/recipes";
import HomePage from "./HomePage";

vi.mock("../../api/recipes", () => ({
  request: vi.fn(),
  apiErrorFromResponse: vi.fn(),
}));

function entry(
  id: number,
  plannedDate: string,
  mealType: string,
  course: string | null,
  title: string,
) {
  return {
    id,
    planned_date: plannedDate,
    meal_type: mealType,
    course,
    recipe_title: title,
  };
}

function mockData(
  entries: unknown[] = [],
  items: unknown[] = [],
  ingredients: unknown[] = [],
) {
  vi.mocked(request).mockImplementation(async (path: string) => {
    if (path.startsWith("/meal-plan")) return { entries };
    if (path.startsWith("/shopping-lists/")) return { items };
    return ingredients;
  });
}

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage householdName="Familie Muster" />
    </MemoryRouter>,
  );
}

const block = (name: string) => within(screen.getByRole("article", { name }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("TZ", "Europe/Berlin");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("shows today's meals in week plan order, open items and low ingredients", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 12));
  mockData(
    [
      entry(1, "2026-12-31", "dinner", "dessert", "Eis"),
      entry(2, "2026-12-31", "dinner", "main", "Raclette"),
      entry(3, "2026-12-31", "breakfast", null, "Müsli"),
      entry(4, "2026-12-30", "lunch", null, "Gestriges"),
    ],
    [
      { id: "recipe", checked: false, manual: false },
      { id: "manual:1", checked: false, manual: true },
      { id: "always:2", checked: false, is_always_available: true },
      { id: "done", checked: true, manual: false },
    ],
    [
      { ingredient_id: 1, name: "Salz", is_low: true },
      { ingredient_id: 2, name: "Mehl", is_low: false },
    ],
  );
  renderHome();

  expect(
    screen.getByRole("heading", { name: "Willkommen, Familie Muster" }),
  ).toBeInTheDocument();
  await screen.findByText("Salz");
  expect(
    block("Heute auf dem Plan")
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual([
    "FrühstückMüsli",
    "Abendessen · HauptgangRaclette",
    "Abendessen · NachtischEis",
  ]);
  expect(block("Einkauf diese Woche").getByText("3")).toBeInTheDocument();
  expect(screen.queryByText("Mehl")).not.toBeInTheDocument();
  for (const [name, href] of [
    ["Heute auf dem Plan", "/wochenplan"],
    ["Einkauf diese Woche", "/einkauf"],
    ["Fast leer im Vorrat", "/vorrat"],
  ]) {
    expect(block(name).getByRole("link")).toHaveAttribute("href", href);
  }
});

it("shows an empty state for every block", async () => {
  mockData();
  renderHome();

  expect(
    await screen.findByText("Für heute ist nichts geplant."),
  ).toBeInTheDocument();
  expect(screen.getByText("Diese Woche ist nichts offen.")).toBeInTheDocument();
  expect(screen.getByText("Nichts ist fast leer.")).toBeInTheDocument();
});

it("reports a failed block without presenting it as empty", async () => {
  mockData();
  const working = vi.mocked(request).getMockImplementation()!;
  vi.mocked(request).mockImplementation(async (path: string) => {
    if (path.startsWith("/shopping-lists/")) throw new Error("offline");
    return working(path);
  });
  renderHome();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Konnte nicht geladen werden.",
  );
  expect(
    screen.queryByText("Diese Woche ist nichts offen."),
  ).not.toBeInTheDocument();
});

it.each([
  ["at New Year", new Date(2027, 0, 1, 0, 5), "2027-01-01", "2026-12-28"],
  ["on Monday", new Date(2027, 0, 4, 0, 5), "2027-01-04", "2027-01-04"],
])(
  "uses the device's local date shortly after midnight %s",
  async (_label, now, today, weekStart) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    // Ohne wirksame Zeitzone würde der Test eine UTC-Berechnung nicht bemerken.
    expect(now.toISOString().slice(0, 10)).not.toBe(today);
    mockData([entry(1, today, "lunch", null, "Neujahrssuppe")]);
    renderHome();

    expect(await screen.findByText("Neujahrssuppe")).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(
      `/meal-plan?week_start=${weekStart}`,
      expect.anything(),
    );
    expect(request).toHaveBeenCalledWith(
      `/shopping-lists/${weekStart}`,
      expect.anything(),
    );
  },
);

it("moves to the new day while the page stays open over midnight", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
  mockData([
    entry(1, "2026-12-31", "dinner", null, "Silvesteressen"),
    entry(2, "2027-01-01", "lunch", null, "Neujahrssuppe"),
  ]);
  renderHome();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByText("Silvesteressen")).toBeInTheDocument();

  await act(() => vi.advanceTimersByTimeAsync(61_000));

  expect(screen.getByText("Neujahrssuppe")).toBeInTheDocument();
  expect(screen.queryByText("Silvesteressen")).not.toBeInTheDocument();
});
