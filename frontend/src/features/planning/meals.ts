import type { MealCourse, MealPlanEntry, MealType } from "../../types/mealPlan";

export const meals: { type: MealType; label: string }[] = [
  { type: "breakfast", label: "Frühstück" },
  { type: "lunch", label: "Mittagessen" },
  { type: "afternoon", label: "Kaffee & Kuchen (16 Uhr)" },
  { type: "dinner", label: "Abendessen" },
];

export const courses: { type: MealCourse; label: string }[] = [
  { type: "starter", label: "Vorspeise" },
  { type: "main", label: "Hauptgang" },
  { type: "side", label: "Beilage" },
  { type: "dessert", label: "Nachtisch" },
];

function mealRank(entry: MealPlanEntry): number {
  return meals.findIndex((meal) => meal.type === entry.meal_type);
}

function courseRank(entry: MealPlanEntry): number {
  const rank = courses.findIndex((course) => course.type === entry.course);
  return rank === -1 ? courses.length : rank;
}

export function compareMealEntries(
  left: MealPlanEntry,
  right: MealPlanEntry,
): number {
  return (
    mealRank(left) - mealRank(right) ||
    courseRank(left) - courseRank(right) ||
    left.id - right.id
  );
}
