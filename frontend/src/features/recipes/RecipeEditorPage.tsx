import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { createRecipe, getRecipe, updateRecipe } from "../../api/recipes";
import type {
  RecipeDetail,
  RecipeImportPreview,
  RecipeInput,
} from "../../types/recipe";
import RecipeForm from "./RecipeForm";
import { formValuesFromRecipe } from "./recipeFormData";

function RecipeEditorPage() {
  const { recipeId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const importedRecipe = (
    location.state as { importedRecipe?: RecipeImportPreview } | null
  )?.importedRecipe;
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!recipeId) {
      return;
    }
    const controller = new AbortController();
    getRecipe(Number(recipeId), controller.signal)
      .then(setRecipe)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(
            cause instanceof Error
              ? cause.message
              : "Rezept konnte nicht geladen werden.",
          );
        }
      });
    return () => controller.abort();
  }, [recipeId]);

  async function saveRecipe(input: RecipeInput) {
    setSaveError(null);
    try {
      const saved = recipe
        ? await updateRecipe(recipe.id, { ...input, version: recipe.version })
        : await createRecipe(input);
      navigate(`/rezepte/${saved.id}`, { replace: true });
    } catch (cause) {
      setSaveError(
        cause instanceof Error
          ? cause.message
          : "Rezept konnte nicht gespeichert werden.",
      );
    }
  }

  if (loadError) {
    return (
      <section className="recipe-editor-page">
        <p className="form-message form-message-error" role="alert">
          {loadError}
        </p>
        <Link className="text-link" to="/rezepte">
          Zur Rezeptübersicht
        </Link>
      </section>
    );
  }
  if (recipeId && !recipe) {
    return <p className="empty-state">Rezept wird geladen …</p>;
  }
  if (recipe?.is_archived) {
    return (
      <section className="recipe-editor-page">
        <p className="form-message form-message-error" role="alert">
          Reaktiviere das archivierte Rezept zuerst, um es zu bearbeiten.
        </p>
        <Link className="text-link" to={`/rezepte/${recipe.id}`}>
          Zum Rezept
        </Link>
      </section>
    );
  }

  return (
    <section className="recipe-editor-page">
      <Link
        className="text-link"
        to={recipe ? `/rezepte/${recipe.id}` : "/rezepte"}
      >
        ← {recipe ? "Zum Rezept" : "Zur Rezeptübersicht"}
      </Link>
      <p className="eyebrow">
        {recipe
          ? "REZEPT BEARBEITEN"
          : importedRecipe
            ? "PDF-VORSCHAU PRÜFEN"
            : "NEUE IDEE FESTHALTEN"}
      </p>
      <h1>
        {recipe
          ? recipe.title
          : importedRecipe
            ? "Importiertes Rezept prüfen"
            : "Rezept hinzufügen"}
      </h1>
      {importedRecipe && (
        <p className="form-message">
          {importedRecipe.page_count} PDF-
          {importedRecipe.page_count === 1 ? "Seite" : "Seiten"}{" "}
          {importedRecipe.used_ocr
            ? "per lokaler Texterkennung eingelesen"
            : "mit eingebettetem Text eingelesen"}
          . Bitte alle Angaben vor dem Speichern prüfen.
        </p>
      )}
      {saveError && (
        <p className="form-message form-message-error" role="alert">
          {saveError}
        </p>
      )}
      <RecipeForm
        key={recipe?.id ?? importedRecipe?.title ?? "new"}
        initialValues={
          recipe
            ? formValuesFromRecipe(recipe)
            : importedRecipe
              ? {
                  title: importedRecipe.title,
                  description: importedRecipe.description ?? "",
                  source_url: "",
                  base_servings: importedRecipe.base_servings,
                  preparation_minutes:
                    importedRecipe.preparation_minutes?.toString() ?? "",
                  cooking_minutes:
                    importedRecipe.cooking_minutes?.toString() ?? "",
                  ingredients: importedRecipe.ingredients.map((ingredient) => ({
                    ...ingredient,
                    amount: ingredient.amount?.replace(".", ",") ?? "",
                    amount_text: ingredient.amount_text ?? "",
                    unit: ingredient.unit ?? "",
                    note: ingredient.note ?? "",
                  })),
                  steps: importedRecipe.steps.map((instruction) => ({
                    instruction,
                  })),
                  categories: "",
                  tags: "",
                }
              : undefined
        }
        submitLabel={recipe ? "Änderungen speichern" : "Rezept speichern"}
        onSubmit={saveRecipe}
      />
    </section>
  );
}

export default RecipeEditorPage;
