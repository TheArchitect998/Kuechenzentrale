export interface RecipeIngredient {
  name: string;
  amount: string | null;
  amount_text: string | null;
  unit: string | null;
  note: string | null;
  position: number;
}

export interface RecipeSummary {
  id: number;
  title: string;
  description: string | null;
  base_servings: number;
  preparation_minutes: number | null;
  cooking_minutes: number | null;
  rating: number | null;
  is_favorite: boolean;
  last_cooked_at: string | null;
  has_image: boolean;
  categories: string[];
  tags: string[];
  ingredient_names: string[];
  is_archived: boolean;
  version: number;
  updated_at: string;
}

export interface RecipeDetail extends RecipeSummary {
  source_url: string | null;
  ingredients: RecipeIngredient[];
  steps: string[];
  created_at: string;
}

export interface RecipeInputIngredient {
  name: string;
  amount: string | null;
  amount_text: string | null;
  unit: string | null;
  note: string | null;
}

export interface RecipeInput {
  title: string;
  description: string | null;
  source_url: string | null;
  base_servings: number;
  preparation_minutes: number | null;
  cooking_minutes: number | null;
  ingredients: RecipeInputIngredient[];
  steps: string[];
  categories: string[];
  tags: string[];
}

export interface RecipeUpdateInput extends RecipeInput {
  version: number;
}

export interface RecipePage {
  items: RecipeSummary[];
  total: number;
  page: number;
  page_size: number;
}

export type RecipeRatingFilter = number | "unrated";
export type RecipeSortBy = "updated" | "rating" | "last_cooked";
export type RecipeSortOrder = "asc" | "desc";

export interface RecipeImportPreview {
  title: string;
  description: string | null;
  base_servings: number;
  preparation_minutes: number | null;
  cooking_minutes: number | null;
  ingredients: RecipeInputIngredient[];
  steps: string[];
  used_ocr: boolean;
  page_count: number;
}
