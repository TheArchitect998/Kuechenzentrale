import { apiErrorFromResponse, request } from "./recipes";
import type {
  ManualShoppingItemCreate,
  ManualShoppingItemUpdate,
  ShoppingItemUpdate,
  ShoppingList,
  ShoppingListItem,
} from "../types/shopping";

export function getShoppingList(
  weekStart: string,
  signal: AbortSignal,
): Promise<ShoppingList> {
  return request(`/shopping-lists/${weekStart}`, { signal });
}

export function updateShoppingSelection(
  weekStart: string,
  selectedDates: string[],
): Promise<string[]> {
  return request(`/shopping-lists/${weekStart}/selection`, {
    method: "PUT",
    body: JSON.stringify({ selected_dates: selectedDates }),
  });
}

export function updateShoppingItem(
  weekStart: string,
  input: ShoppingItemUpdate,
): Promise<ShoppingListItem> {
  return request(`/shopping-lists/${weekStart}/items`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function setAlwaysAvailableIngredient(
  ingredientId: number,
  isLow: boolean,
): Promise<{ is_low: boolean }> {
  return request(`/ingredients/${ingredientId}/always-available`, {
    method: "PUT",
    body: JSON.stringify({ is_low: isLow }),
  });
}

export async function removeAlwaysAvailableIngredient(
  ingredientId: number,
): Promise<void> {
  const response = await fetch(
    `/api/ingredients/${ingredientId}/always-available`,
    { method: "DELETE", headers: { "X-Kuechenzentrale": "1" } },
  );
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Die Immer-da-Zutat konnte nicht entfernt werden.",
    );
  }
}

export function createManualShoppingItem(
  weekStart: string,
  input: ManualShoppingItemCreate,
): Promise<ShoppingListItem> {
  return request(`/shopping-lists/${weekStart}/manual`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateManualShoppingItem(
  weekStart: string,
  stateId: number,
  input: ManualShoppingItemUpdate,
): Promise<ShoppingListItem> {
  return request(`/shopping-lists/${weekStart}/manual/${stateId}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteManualShoppingItem(
  weekStart: string,
  stateId: number,
): Promise<void> {
  const response = await fetch(
    `/api/shopping-lists/${weekStart}/manual/${stateId}`,
    { method: "DELETE", headers: { "X-Kuechenzentrale": "1" } },
  );
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Der manuelle Einkaufseintrag konnte nicht entfernt werden.",
    );
  }
}
