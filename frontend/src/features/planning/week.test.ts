import { describe, expect, it } from "vitest";
import { formatDateInput, mondayOf, shiftWeek, weekDates } from "./week";

describe("week date helpers", () => {
  it("finds Monday and returns seven dates across a year boundary", () => {
    const monday = mondayOf(new Date(2027, 0, 1, 12));

    expect(formatDateInput(monday)).toBe("2026-12-28");
    expect(weekDates(formatDateInput(monday)).map(formatDateInput)).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it("shifts exactly one Monday-based week in either direction", () => {
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
    expect(shiftWeek("2027-01-04", -1)).toBe("2026-12-28");
  });
});
