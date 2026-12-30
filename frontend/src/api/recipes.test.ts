import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listRecipes, rateRecipe, request } from "./recipes";

describe("API error responses", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  describe("recipe ratings API", () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ items: [], total: 0, page: 1, page_size: 24 }),
      });
      vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("sends the rating filter and selected sort direction", async () => {
      await listRecipes(
        "",
        1,
        "",
        "",
        new AbortController().signal,
        24,
        false,
        "unrated",
        "rating",
        "asc",
      );

      expect(fetchMock.mock.calls[0][0]).toBe(
        "/api/recipes?page=1&page_size=24&unrated=true&sort_by=rating&sort_order=asc",
      );
    });

    it("sends null when clearing a recipe rating", async () => {
      await rateRecipe(8, null);

      expect(fetchMock).toHaveBeenCalledWith(
        "/api/recipes/8/rating",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ rating: null }),
        }),
      );
    });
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
