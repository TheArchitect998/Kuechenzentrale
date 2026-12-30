import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listRecipeLabels, listRecipes, rateRecipe } from "../../api/recipes";
import { downloadTransfer } from "../../api/transfer";
import type { RecipePage } from "../../types/recipe";
import { formatCookedDate } from "../../utils/formatCookedDate";
import RecipeRating from "./RecipeRating";

type RatingFilter = "all" | "unrated" | "1" | "2" | "3" | "4" | "5";
type RecipeSort = "updated" | "rating-desc" | "rating-asc" | "last_cooked";

function parseRatingFilter(value: string): RatingFilter | null {
  switch (value) {
    case "all":
    case "unrated":
    case "1":
    case "2":
    case "3":
    case "4":
    case "5":
      return value;
    default:
      return null;
  }
}

function parseRecipeSort(value: string): RecipeSort | null {
  switch (value) {
    case "updated":
    case "rating-desc":
    case "rating-asc":
    case "last_cooked":
      return value;
    default:
      return null;
  }
}

function RecipeListPage({ archived = false }: { archived?: boolean }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("all");
  const [sort, setSort] = useState<RecipeSort>("updated");
  const [favorite, setFavorite] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [result, setResult] = useState<RecipePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const filter =
      ratingFilter === "all"
        ? undefined
        : ratingFilter === "unrated"
          ? ratingFilter
          : Number(ratingFilter);
    const sortBy =
      sort === "updated" || sort === "last_cooked" ? sort : "rating";
    const sortOrder = sort === "rating-asc" ? "asc" : "desc";
    listRecipes(
      search,
      page,
      category,
      tag,
      controller.signal,
      24,
      archived,
      filter,
      sortBy,
      sortOrder,
      favorite,
    )
      .then((data) => {
        setResult(data);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Rezepte konnten nicht geladen werden.",
          );
        }
      });
    return () => controller.abort();
  }, [search, page, category, tag, ratingFilter, sort, archived, favorite]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      listRecipeLabels("categories", controller.signal),
      listRecipeLabels("tags", controller.signal),
    ])
      .then(([categoryNames, tagNames]) => {
        setCategories(categoryNames);
        setTags(tagNames);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setFilterError(
            cause instanceof Error
              ? cause.message
              : "Filter konnten nicht geladen werden.",
          );
        }
      });
    return () => controller.abort();
  }, []);

  const pageCount = result
    ? Math.max(1, Math.ceil(result.total / result.page_size))
    : 1;

  async function changeRating(recipeId: number, rating: number | null) {
    try {
      const updated = await rateRecipe(recipeId, rating);
      setResult((current) =>
        current
          ? {
              ...current,
              items: current.items.map((recipe) =>
                recipe.id === recipeId
                  ? { ...recipe, rating: updated.rating }
                  : recipe,
              ),
            }
          : current,
      );
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Die Bewertung konnte nicht gespeichert werden.",
      );
    }
  }

  async function exportRecipes() {
    try {
      await downloadTransfer("/recipes", "rezepte.json");
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Export fehlgeschlagen.",
      );
    }
  }

  return (
    <section className="recipe-page">
      <div className="recipe-page-heading">
        <div>
          <p className="eyebrow">
            {archived ? "DEIN ARCHIV" : "DEINE SAMMLUNG"}
          </p>
          <h1>{archived ? "Archivierte Rezepte" : "Deine Rezepte"}</h1>
          <p className="intro">
            {archived
              ? "Archivierte Rezepte bleiben erhalten und können jederzeit reaktiviert werden."
              : "Finde deine Lieblingsgerichte und halte neue Ideen fest."}
          </p>
        </div>
        {archived ? (
          <Link className="button button-secondary" to="/rezepte">
            Aktive Rezepte
          </Link>
        ) : (
          <div className="recipe-list-actions">
            <Link className="button button-secondary" to="/rezepte/archiv">
              Archiv ansehen
            </Link>
            <Link className="button button-secondary" to="/rezepte/importieren">
              PDF importieren
            </Link>
            <Link
              className="button button-secondary"
              to="/rezepte/json-importieren"
            >
              JSON importieren
            </Link>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => void exportRecipes()}
            >
              Alle als JSON exportieren
            </button>
            <Link className="button button-primary" to="/rezepte/neu">
              Rezept hinzufügen <span aria-hidden="true">+</span>
            </Link>
          </div>
        )}
      </div>

      <label className="recipe-search">
        <span aria-hidden="true">⌕</span>
        <span className="visually-hidden">Rezepte und Zutaten durchsuchen</span>
        <input
          type="search"
          value={search}
          placeholder="Nach Rezept oder Zutat suchen"
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </label>

      <div className="recipe-filters">
        <label>
          Favoriten
          <select
            value={favorite ? "yes" : "all"}
            onChange={(event) => {
              setFavorite(event.currentTarget.value === "yes");
              setPage(1);
            }}
          >
            <option value="all">Alle Rezepte</option>
            <option value="yes">Nur Favoriten</option>
          </select>
        </label>
        <label>
          Kategorie
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Alle Kategorien</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tag
          <select
            value={tag}
            onChange={(event) => {
              setTag(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Alle Tags</option>
            {tags.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bewertung
          <select
            value={ratingFilter}
            onChange={(event) => {
              const nextFilter = parseRatingFilter(event.currentTarget.value);
              if (nextFilter !== null) {
                setRatingFilter(nextFilter);
                setPage(1);
              }
            }}
          >
            <option value="all">Alle Bewertungen</option>
            <option value="unrated">Nicht bewertet</option>
            {Array.from({ length: 5 }, (_, index) => index + 1).map(
              (rating) => (
                <option key={rating} value={rating}>
                  {rating} {rating === 1 ? "Stern" : "Sterne"}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          Sortierung
          <select
            value={sort}
            onChange={(event) => {
              const nextSort = parseRecipeSort(event.currentTarget.value);
              if (nextSort !== null) {
                setSort(nextSort);
                setPage(1);
              }
            }}
          >
            <option value="updated">Zuletzt geändert</option>
            <option value="last_cooked">Zuletzt gekocht</option>
            <option value="rating-desc">Bewertung: höchste zuerst</option>
            <option value="rating-asc">Bewertung: niedrigste zuerst</option>
          </select>
        </label>
      </div>

      {filterError && (
        <p className="form-message form-message-error" role="alert">
          {filterError}
        </p>
      )}
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
      {!result && !error && (
        <p className="empty-state">Rezepte werden geladen …</p>
      )}
      {result && result.items.length === 0 && (
        <div className="empty-state">
          <h2>
            {search || favorite
              ? "Keine passenden Rezepte"
              : archived
                ? "Das Archiv ist noch leer"
                : "Deine Sammlung ist noch leer"}
          </h2>
          <p>
            {search || favorite
              ? "Ändere deine Suche oder Filter."
              : archived
                ? "Archivierte Rezepte erscheinen hier."
                : "Lege dein erstes Rezept an, damit du es später schnell wiederfindest."}
          </p>
        </div>
      )}

      {result && result.items.length > 0 && (
        <>
          <div className="recipe-grid">
            {result.items.map((recipe) => (
              <article className="recipe-card" key={recipe.id}>
                {recipe.has_image && (
                  <img
                    className="recipe-card-image"
                    src={`/api/recipes/${recipe.id}/image?v=${recipe.version}`}
                    alt=""
                  />
                )}
                <div className="recipe-card-top">
                  <span className="recipe-card-mark" aria-hidden="true">
                    R
                  </span>
                  <span className="recipe-card-servings">
                    {recipe.base_servings} Portionen
                  </span>
                </div>
                <h2>
                  <Link to={`/rezepte/${recipe.id}`}>{recipe.title}</Link>
                </h2>
                {recipe.is_favorite && <span>♥ Favorit</span>}
                {recipe.last_cooked_at && (
                  <span>
                    Zuletzt gekocht: {formatCookedDate(recipe.last_cooked_at)}
                  </span>
                )}
                <p className="recipe-card-description">
                  {recipe.description ||
                    recipe.ingredient_names.join(" · ") ||
                    "Noch keine Beschreibung"}
                </p>
                <RecipeRating
                  rating={recipe.rating}
                  onChange={(rating) => changeRating(recipe.id, rating)}
                />
                <div className="recipe-card-meta">
                  {recipe.preparation_minutes !== null && (
                    <span>{recipe.preparation_minutes} Min. Vorbereitung</span>
                  )}
                  {recipe.cooking_minutes !== null && (
                    <span>{recipe.cooking_minutes} Min. Kochzeit</span>
                  )}
                </div>
                <div className="recipe-card-bottom">
                  <span className="recipe-card-tags">
                    {[...recipe.categories, ...recipe.tags]
                      .slice(0, 3)
                      .join(" · ")}
                  </span>
                  <Link
                    className="text-link"
                    to={`/rezepte/${recipe.id}`}
                    aria-label={`${recipe.title} öffnen`}
                  >
                    Öffnen <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <div className="pagination" aria-label="Rezeptseiten">
            <button
              className="button button-secondary"
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Zurück
            </button>
            <span>
              Seite {page} von {pageCount}
            </span>
            <button
              className="button button-secondary"
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage((current) => current + 1)}
            >
              Weiter
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export default RecipeListPage;
