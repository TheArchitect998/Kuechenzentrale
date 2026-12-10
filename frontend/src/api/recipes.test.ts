import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "./recipes";

describe("API error responses", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps structured FastAPI validation messages", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      text: async () =>
        JSON.stringify({
          detail: [{ msg: "Zutat fehlt" }, { msg: "Menge ist ungültig" }],
        }),
    });

    await expect(request("/recipes")).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      message: "Zutat fehlt; Menge ist ungültig",
    });
  });

  it("shows a useful fallback for non-JSON server errors", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => "<html>Bad Gateway</html>",
    });

    await expect(request("/recipes")).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
      message: "Die Anfrage ist fehlgeschlagen. (HTTP 502).",
    });
  });
});
