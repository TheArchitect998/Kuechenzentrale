import { describe, expect, it } from "vitest";
import { formatAmount } from "./formatAmount";

describe("formatAmount", () => {
  it("removes insignificant decimal zeros", () => {
    expect(formatAmount("400.000")).toBe("400");
    expect(formatAmount("250.500")).toBe("250,5");
  });
});
