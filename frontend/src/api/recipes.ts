import type {
  RecipeDetail,
  RecipeInput,
  RecipePage,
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

interface NamePage {
  items: { id: number; name: string }[];
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api${path}`, { ...init, headers });
  if (!response.ok) {
    const body = (await response.json()) as { detail?: unknown };
    const detail = Array.isArray(body.detail)
      ? body.detail
          .map((item: { msg?: string }) => item.msg)
          .filter(Boolean)
          .join("; ")
      : body.detail;
    throw new ApiError(
      typeof detail === "string" ? detail : "Die Anfrage ist fehlgeschlagen.",
      response.status,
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
  });
  if (!response.ok) {
    const body = (await response.json()) as { detail?: unknown };
    throw new ApiError(
      typeof body.detail === "string"
        ? body.detail
        : "Das Rezept konnte nicht archiviert werden.",
      response.status,
    );
  }
}

export function restoreRecipe(id: number): Promise<RecipeDetail> {
  return request(`/recipes/${id}/restore`, { method: "POST" });
}
