import { request } from "./recipes";

export interface PantryIngredient {
  ingredient_id: number;
  name: string;
  category: string;
  is_low: boolean;
  already_present: boolean;
}

interface IngredientPage {
  items: { id: number; name: string }[];
}

export function getPantryIngredients(
  signal: AbortSignal,
): Promise<PantryIngredient[]> {
  return request("/ingredients/always-available", { signal });
}

export function searchIngredientCatalog(
  search: string,
  signal: AbortSignal,
): Promise<IngredientPage> {
  const params = new URLSearchParams({ search, page_size: "8" });
  return request(`/ingredients?${params}`, { signal });
}

export function addPantryIngredient(name: string): Promise<PantryIngredient> {
  return request("/ingredients/always-available", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}
