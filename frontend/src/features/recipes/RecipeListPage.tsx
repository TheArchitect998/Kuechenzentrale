import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listRecipeLabels, listRecipes } from "../../api/recipes";
import type { RecipePage } from "../../types/recipe";

function RecipeListPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [result, setResult] = useState<RecipePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listRecipes(search, page, category, tag, controller.signal)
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
  }, [search, page, category, tag]);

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

  return (
    <section className="recipe-page">
      <div className="recipe-page-heading">
        <div>
          <p className="eyebrow">DEINE SAMMLUNG</p>
          <h1>Deine Rezepte</h1>
          <p className="intro">
            Finde deine Lieblingsgerichte und halte neue Ideen fest.
          </p>
        </div>
        <Link className="button button-primary" to="/rezepte/neu">
          Rezept hinzufügen <span aria-hidden="true">+</span>
        </Link>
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
            {search
              ? "Keine passenden Rezepte"
              : "Deine Sammlung ist noch leer"}
          </h2>
          <p>
            {search
              ? "Versuche einen anderen Suchbegriff."
              : "Lege dein erstes Rezept an, damit du es später schnell wiederfindest."}
          </p>
        </div>
      )}

      {result && result.items.length > 0 && (
        <>
          <div className="recipe-grid">
            {result.items.map((recipe) => (
              <article className="recipe-card" key={recipe.id}>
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
                <p className="recipe-card-description">
                  {recipe.description ||
                    recipe.ingredient_names.join(" · ") ||
                    "Noch keine Beschreibung"}
                </p>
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
