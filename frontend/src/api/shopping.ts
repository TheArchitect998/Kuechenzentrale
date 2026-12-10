import { ApiError, request } from "./recipes";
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
    { method: "DELETE" },
  );
  if (!response.ok) {
    const body = (await response.json()) as { detail?: unknown };
    throw new ApiError(
      typeof body.detail === "string"
        ? body.detail
        : "Der manuelle Einkaufseintrag konnte nicht entfernt werden.",
      response.status,
    );
  }
}
