export interface ShoppingItemSource {
  recipe_id: number;
  recipe_title: string;
  planned_date: string;
  note: string | null;
}

export interface AlwaysAvailableIngredient {
  ingredient_id: number;
  name: string;
  category: string;
}

export interface ShoppingListItem {
  id: string;
  item_key: string;
  ingredient_id: number | null;
  name: string;
  amount: string | null;
  amount_text: string | null;
  unit: string | null;
  category: string;
  category_override: string | null;
  checked: boolean;
  manual: boolean;
  is_always_available: boolean;
  has_override: boolean;
  position: number;
  sources: ShoppingItemSource[];
}

export interface ShoppingList {
  week_start: string;
  selected_dates: string[];
  categories: string[];
  items: ShoppingListItem[];
  always_available: AlwaysAvailableIngredient[];
}

export interface ShoppingItemUpdate {
  item_key: string;
  checked?: boolean;
  amount_override?: string | null;
  amount_text_override?: string | null;
  unit_override?: string | null;
  category_override?: string | null;
}

export interface ManualShoppingItemCreate {
  name: string;
  amount?: string | null;
  amount_text?: string | null;
  unit?: string | null;
  category_override?: string | null;
}

export interface ManualShoppingItemUpdate {
  name?: string;
  checked?: boolean;
  amount_override?: string | null;
  amount_text_override?: string | null;
  unit_override?: string | null;
  category_override?: string | null;
}
