import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ApiError,
  archiveRecipe,
  getRecipe,
  rateRecipe,
  restoreRecipe,
} from "../../api/recipes";
import type { RecipeDetail } from "../../types/recipe";
import { formatAmount } from "../../utils/formatAmount";
import RecipeRating from "./RecipeRating";

function RecipeDetailPage() {
  const { recipeId } = useParams();
  const navigate = useNavigate();
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatingArchive, setUpdatingArchive] = useState(false);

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

  async function handleArchive() {
    if (!recipe) {
      return;
    }
    setUpdatingArchive(true);
    setError(null);
    try {
      await archiveRecipe(recipe.id);
      navigate("/rezepte", { replace: true });
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status === 409 &&
        window.confirm(cause.message)
      ) {
        try {
          await archiveRecipe(recipe.id, true);
          navigate("/rezepte", { replace: true });
        } catch (confirmationError) {
          setError(
            confirmationError instanceof Error
              ? confirmationError.message
              : "Rezept konnte nicht archiviert werden.",
          );
          setUpdatingArchive(false);
        }
        return;
      }
      if (!(cause instanceof ApiError && cause.status === 409)) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Rezept konnte nicht archiviert werden.",
        );
      }
      setUpdatingArchive(false);
    }
  }

  async function handleRestore() {
    if (!recipe) {
      return;
    }
    setUpdatingArchive(true);
    setError(null);
    try {
      setRecipe(await restoreRecipe(recipe.id));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Rezept konnte nicht reaktiviert werden.",
      );
    } finally {
      setUpdatingArchive(false);
    }
  }

  async function changeRating(rating: number | null) {
    if (!recipe) {
      return;
    }
    try {
      setRecipe(await rateRecipe(recipe.id, rating));
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Die Bewertung konnte nicht gespeichert werden.",
      );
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
      <Link
        className="text-link"
        to={recipe.is_archived ? "/rezepte/archiv" : "/rezepte"}
      >
        ← {recipe.is_archived ? "Zum Archiv" : "Zur Rezeptübersicht"}
      </Link>
      <div className="recipe-detail-heading">
        <div>
          <p className="eyebrow">
            {recipe.is_archived ? "AUS DEINEM ARCHIV" : "AUS DEINER SAMMLUNG"}
          </p>
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="intro">{recipe.description}</p>}
          <RecipeRating rating={recipe.rating} onChange={changeRating} />
          {recipe.is_archived && (
            <p className="archived-notice">
              Dieses Rezept ist archiviert. Bestehende Wochenplaneinträge
              bleiben erhalten.
            </p>
          )}
        </div>
        <div className="recipe-detail-actions">
          {recipe.is_archived ? (
            <button
              className="button button-primary"
              type="button"
              disabled={updatingArchive}
              onClick={handleRestore}
            >
              Wiederherstellen
            </button>
          ) : (
            <>
              <Link
                className="button button-secondary"
                to={`/rezepte/${recipe.id}/bearbeiten`}
              >
                Bearbeiten
              </Link>
              <button
                className="button button-danger"
                type="button"
                disabled={updatingArchive}
                onClick={handleArchive}
              >
                Archivieren
              </button>
            </>
          )}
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
                  {[formatAmount(ingredient.amount), ingredient.unit]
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
