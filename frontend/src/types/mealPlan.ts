import type { RecipeIngredient } from "./recipe";

export type MealType = "breakfast" | "lunch" | "afternoon" | "dinner";
export type MealCourse = "starter" | "main" | "side" | "dessert";

export interface MealPlanEntry {
  id: number;
  recipe_id: number;
  recipe_title: string;
  recipe_base_servings: number;
  recipe_is_archived: boolean;
  planned_date: string;
  meal_type: MealType;
  course: MealCourse | null;
  planned_servings: number;
  notes: string | null;
  ingredients: RecipeIngredient[];
}

export interface MealPlanEntryInput {
  recipe_id: number;
  planned_date: string;
  meal_type: MealType;
  course: MealCourse | null;
  planned_servings: number;
  notes: string | null;
}

export interface MealPlanWeek {
  week_start: string;
  week_end: string;
  entries: MealPlanEntry[];
}
