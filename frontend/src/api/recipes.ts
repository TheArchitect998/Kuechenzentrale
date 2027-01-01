import type {
  RecipeDetail,
  RecipeImportPreview,
  RecipeInput,
  RecipePage,
  RecipeRatingFilter,
  RecipeSortBy,
  RecipeSortOrder,
  RecipeUpdateInput,
} from "../types/recipe";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiErrorFromResponse(
  response: Response,
  fallback: string,
): Promise<ApiError> {
  if (response.status === 401 && !response.url?.includes("/api/auth/login")) {
    window.dispatchEvent(new Event("auth-required"));
  }
  const rawBody = await response.text();
  if (rawBody) {
    try {
      const body: unknown = JSON.parse(rawBody);
      if (typeof body === "object" && body !== null && "detail" in body) {
        const detail = body.detail;
        if (typeof detail === "string" && detail) {
          return new ApiError(detail, response.status);
        }
        if (Array.isArray(detail)) {
          const messages = detail
            .map((item: unknown) =>
              typeof item === "object" &&
              item !== null &&
              "msg" in item &&
              typeof item.msg === "string"
                ? item.msg
                : "",
            )
            .filter(Boolean);
          if (messages.length > 0) {
            return new ApiError(messages.join("; "), response.status);
          }
        }
      }
    } catch (cause) {
      if (!(cause instanceof SyntaxError)) {
        throw cause;
      }
    }
  }
  return new ApiError(
    `${fallback} (HTTP ${response.status}).`,
    response.status,
  );
}

interface NamePage {
  items: { id: number; name: string }[];
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Kuechenzentrale", "1");
  if (init?.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api${path}`, { ...init, headers });
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Die Anfrage ist fehlgeschlagen.",
    );
  }
  return (await response.json()) as T;
}

export function listRecipes(
  search: string,
  page: number,
  category: string,
  tag: string,
  signal: AbortSignal,
  pageSize = 24,
  archived = false,
  ratingFilter?: RecipeRatingFilter,
  sortBy: RecipeSortBy = "updated",
  sortOrder: RecipeSortOrder = "desc",
  favorite = false,
): Promise<RecipePage> {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (search.trim()) {
    params.set("search", search.trim());
  }
  if (category) {
    params.set("category", category);
  }
  if (tag) {
    params.set("tag", tag);
  }
  if (archived) {
    params.set("archived", "true");
  }
  if (ratingFilter === "unrated") {
    params.set("unrated", "true");
  } else if (ratingFilter !== undefined) {
    params.set("rating", String(ratingFilter));
  }
  if (favorite) {
    params.set("favorite", "true");
  }
  if (sortBy !== "updated") {
    params.set("sort_by", sortBy);
    params.set("sort_order", sortOrder);
  }
  return request(`/recipes?${params}`, { signal });
}

export async function listRecipeLabels(
  type: "categories" | "tags",
  signal: AbortSignal,
): Promise<string[]> {
  const page = await request<NamePage>(`/${type}?page_size=200`, { signal });
  return page.items.map((item) => item.name);
}

export function getRecipe(
  id: number,
  signal?: AbortSignal,
): Promise<RecipeDetail> {
  return request(`/recipes/${id}`, { signal });
}

export function rateRecipe(
  id: number,
  rating: number | null,
): Promise<RecipeDetail> {
  return request(`/recipes/${id}/rating`, {
    method: "PUT",
    body: JSON.stringify({ rating }),
  });
}

export function favoriteRecipe(
  id: number,
  isFavorite: boolean,
): Promise<RecipeDetail> {
  return request(`/recipes/${id}/favorite`, {
    method: "PUT",
    body: JSON.stringify({ is_favorite: isFavorite }),
  });
}

export function markRecipeCooked(id: number): Promise<RecipeDetail> {
  return request(`/recipes/${id}/cooked`, { method: "POST" });
}

export async function uploadRecipeImage(
  id: number,
  file: File,
): Promise<RecipeDetail> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(`/api/recipes/${id}/image`, {
    method: "PUT",
    headers: { Accept: "application/json", "X-Kuechenzentrale": "1" },
    body,
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Das Bild konnte nicht gespeichert werden.",
    );
  }
  return (await response.json()) as RecipeDetail;
}

export function deleteRecipeImage(id: number): Promise<RecipeDetail> {
  return request(`/recipes/${id}/image`, { method: "DELETE" });
}

export function createRecipe(recipe: RecipeInput): Promise<RecipeDetail> {
  return request("/recipes", { method: "POST", body: JSON.stringify(recipe) });
}

export function updateRecipe(
  id: number,
  recipe: RecipeUpdateInput,
): Promise<RecipeDetail> {
  return request(`/recipes/${id}`, {
    method: "PUT",
    body: JSON.stringify(recipe),
  });
}

export async function archiveRecipe(
  id: number,
  confirmPlanned = false,
): Promise<void> {
  const params = confirmPlanned ? "?confirm_planned=true" : "";
  const response = await fetch(`/api/recipes/${id}${params}`, {
    method: "DELETE",
    headers: { "X-Kuechenzentrale": "1" },
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Das Rezept konnte nicht archiviert werden.",
    );
  }
}

export function restoreRecipe(id: number): Promise<RecipeDetail> {
  return request(`/recipes/${id}/restore`, { method: "POST" });
}

export async function importRecipePdf(
  file: File,
): Promise<RecipeImportPreview> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/recipes/import-pdf", {
    method: "POST",
    headers: { Accept: "application/json", "X-Kuechenzentrale": "1" },
    body,
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Das PDF konnte nicht gelesen werden.",
    );
  }
  return (await response.json()) as RecipeImportPreview;
}
