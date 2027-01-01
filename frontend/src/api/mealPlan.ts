import { apiErrorFromResponse, request } from "./recipes";
import type {
  MealPlanEntry,
  MealPlanEntryInput,
  MealPlanWeek,
} from "../types/mealPlan";

export function getMealPlan(
  weekStart: string,
  signal: AbortSignal,
): Promise<MealPlanWeek> {
  const params = new URLSearchParams({ week_start: weekStart });
  return request(`/meal-plan?${params}`, { signal });
}

export function createMealPlanEntry(
  input: MealPlanEntryInput,
): Promise<MealPlanEntry> {
  return request("/meal-plan", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateMealPlanEntry(
  id: number,
  input: MealPlanEntryInput,
): Promise<MealPlanEntry> {
  return request(`/meal-plan/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteMealPlanEntry(id: number): Promise<void> {
  const response = await fetch(`/api/meal-plan/${id}`, {
    method: "DELETE",
    headers: { "X-Kuechenzentrale": "1" },
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(
      response,
      "Der Planeintrag konnte nicht entfernt werden.",
    );
  }
}
