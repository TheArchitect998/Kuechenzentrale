import type { RecipeDetail } from "../../types/recipe";
import type { RecipeFormValues } from "./RecipeForm";

export const emptyRecipeValues: RecipeFormValues = {
  title: "",
  description: "",
  source_url: "",
  base_servings: 2,
  preparation_minutes: "",
  cooking_minutes: "",
  ingredients: [{ name: "", amount: "", amount_text: "", unit: "", note: "" }],
  steps: [{ instruction: "" }],
  categories: "",
  tags: "",
};

export function formValuesFromRecipe(recipe: RecipeDetail): RecipeFormValues {
  return {
    title: recipe.title,
    description: recipe.description ?? "",
    source_url: recipe.source_url ?? "",
    base_servings: recipe.base_servings,
    preparation_minutes:
      recipe.preparation_minutes === null
        ? ""
        : String(recipe.preparation_minutes),
    cooking_minutes:
      recipe.cooking_minutes === null ? "" : String(recipe.cooking_minutes),
    ingredients:
      recipe.ingredients.length > 0
        ? recipe.ingredients.map((ingredient) => ({
            name: ingredient.name,
            amount: ingredient.amount?.replace(".", ",") ?? "",
            amount_text: ingredient.amount_text ?? "",
            unit: ingredient.unit ?? "",
            note: ingredient.note ?? "",
          }))
        : [{ name: "", amount: "", amount_text: "", unit: "", note: "" }],
    steps:
      recipe.steps.length > 0
        ? recipe.steps.map((instruction) => ({ instruction }))
        : [{ instruction: "" }],
    categories: recipe.categories.join(", "),
    tags: recipe.tags.join(", "),
  };
}
