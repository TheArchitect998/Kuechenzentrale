import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { deleteRecipe, getRecipe } from "../../api/recipes";
import type { RecipeDetail } from "../../types/recipe";

function RecipeDetailPage() {
  const { recipeId } = useParams();
  const navigate = useNavigate();
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getRecipe(Number(recipeId), controller.signal)
      .then(setRecipe)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Rezept konnte nicht geladen werden.",
          );
        }
      });
    return () => controller.abort();
  }, [recipeId]);

  async function handleDelete() {
    if (!recipe || !window.confirm(`„${recipe.title}“ wirklich löschen?`)) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await deleteRecipe(recipe.id);
      navigate("/rezepte", { replace: true });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Rezept konnte nicht gelöscht werden.",
      );
      setDeleting(false);
    }
  }

  if (error && !recipe) {
    return (
      <p className="form-message form-message-error" role="alert">
        {error}
      </p>
    );
  }
  if (!recipe) {
    return <p className="empty-state">Rezept wird geladen …</p>;
  }

  const totalMinutes =
    (recipe.preparation_minutes ?? 0) + (recipe.cooking_minutes ?? 0);

  return (
    <article className="recipe-detail">
      <Link className="text-link" to="/rezepte">
        ← Zur Rezeptübersicht
      </Link>
      <div className="recipe-detail-heading">
        <div>
          <p className="eyebrow">AUS DEINER SAMMLUNG</p>
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="intro">{recipe.description}</p>}
        </div>
        <div className="recipe-detail-actions">
          <Link
            className="button button-secondary"
            to={`/rezepte/${recipe.id}/bearbeiten`}
          >
            Bearbeiten
          </Link>
          <button
            className="button button-danger"
            type="button"
            disabled={deleting}
            onClick={handleDelete}
          >
            Löschen
          </button>
        </div>
      </div>

      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}

      <div className="recipe-facts">
        <span>
          <strong>{recipe.base_servings}</strong> Portionen
        </span>
        {totalMinutes > 0 && (
          <span>
            <strong>{totalMinutes}</strong> Minuten gesamt
          </span>
        )}
        {recipe.preparation_minutes !== null && (
          <span>
            <strong>{recipe.preparation_minutes}</strong> Min. Vorbereitung
          </span>
        )}
        {recipe.cooking_minutes !== null && (
          <span>
            <strong>{recipe.cooking_minutes}</strong> Min. Kochzeit
          </span>
        )}
      </div>

      {(recipe.categories.length > 0 || recipe.tags.length > 0) && (
        <div className="recipe-labels">
          {[...recipe.categories, ...recipe.tags].map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      )}

      <div className="recipe-detail-grid">
        <section className="recipe-detail-panel">
          <h2>Zutaten</h2>
          <ul className="ingredient-list">
            {recipe.ingredients.map((ingredient, index) => (
              <li key={`${ingredient.position}-${ingredient.name}-${index}`}>
                <span>
                  {[ingredient.amount, ingredient.unit]
                    .filter(Boolean)
                    .join(" ")}
                  {ingredient.amount_text && ` ${ingredient.amount_text}`}
                </span>
                <strong>{ingredient.name}</strong>
                {ingredient.note && <small>{ingredient.note}</small>}
              </li>
            ))}
          </ul>
          {recipe.ingredients.length === 0 && (
            <p>Noch keine Zutaten eingetragen.</p>
          )}
        </section>
        <section className="recipe-detail-panel">
          <h2>Zubereitung</h2>
          {recipe.steps.length > 0 ? (
            <ol className="step-list">
              {recipe.steps.map((step, index) => (
                <li key={`${index}-${step}`}>{step}</li>
              ))}
            </ol>
          ) : (
            <p>Noch keine Zubereitungsschritte eingetragen.</p>
          )}
        </section>
      </div>

      {recipe.source_url && (
        <p className="recipe-source">
          Quelle:{" "}
          <a href={recipe.source_url} target="_blank" rel="noreferrer">
            {recipe.source_url}
          </a>
        </p>
      )}
    </article>
  );
}

export default RecipeDetailPage;
