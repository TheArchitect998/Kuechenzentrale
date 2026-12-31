import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  addPantryIngredient,
  getPantryIngredients,
  searchIngredientCatalog,
} from "../../api/pantry";
import {
  removeAlwaysAvailableIngredient,
  setAlwaysAvailableIngredient,
} from "../../api/shopping";
import type { PantryIngredient } from "../../api/pantry";

function messageFromError(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

function PantryPage() {
  const [ingredients, setIngredients] = useState<PantryIngredient[]>([]);
  const [pantrySearch, setPantrySearch] = useState("");
  const [newIngredientName, setNewIngredientName] = useState("");
  const [suggestions, setSuggestions] = useState<
    { id: number; name: string }[]
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPantryIngredients(controller.signal)
      .then((result) => {
        setIngredients(result);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            messageFromError(cause, "Der Vorrat konnte nicht geladen werden."),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [refreshVersion]);

  useEffect(() => {
    const search = newIngredientName.trim();
    if (!search) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      searchIngredientCatalog(search, controller.signal)
        .then((result) => setSuggestions(result.items))
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) {
            setError(
              messageFromError(
                cause,
                "Zutatvorschläge konnten nicht geladen werden.",
              ),
            );
          }
        });
    }, 200);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [newIngredientName]);

  const visibleIngredients = useMemo(() => {
    const search = pantrySearch.trim().toLocaleLowerCase("de-DE");
    return ingredients.filter(
      (ingredient) =>
        !search ||
        ingredient.name.toLocaleLowerCase("de-DE").includes(search) ||
        ingredient.category.toLocaleLowerCase("de-DE").includes(search),
    );
  }, [ingredients, pantrySearch]);

  const groups = useMemo(() => {
    const grouped = visibleIngredients.reduce<
      Record<string, PantryIngredient[]>
    >((result, ingredient) => {
      (result[ingredient.category] ??= []).push(ingredient);
      return result;
    }, {});
    return Object.entries(grouped)
      .map(
        ([category, items]) =>
          [
            category,
            items.sort((left, right) =>
              left.name.localeCompare(right.name, "de"),
            ),
          ] as const,
      )
      .sort(([left], [right]) => left.localeCompare(right, "de"));
  }, [visibleIngredients]);

  const existingNames = new Set(
    ingredients.map((ingredient) => ingredient.name.toLocaleLowerCase("de-DE")),
  );

  async function addIngredient(name: string) {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Bitte gib einen Zutatenamen ein.");
      return;
    }

    setSaving("add");
    setError(null);
    setMessage(null);
    try {
      const result = await addPantryIngredient(trimmedName);
      setMessage(
        result.already_present
          ? `${result.name} ist bereits im Vorrat; der Status bleibt unverändert.`
          : `${result.name} wurde zum Vorrat hinzugefügt.`,
      );
      setNewIngredientName("");
      setSuggestions([]);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(cause, "Die Zutat konnte nicht hinzugefügt werden."),
      );
    } finally {
      setSaving(null);
    }
  }

  function submitIngredient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void addIngredient(newIngredientName);
  }

  async function updateLowStatus(ingredient: PantryIngredient) {
    setSaving(`ingredient:${ingredient.ingredient_id}`);
    setError(null);
    setMessage(null);
    try {
      await setAlwaysAvailableIngredient(
        ingredient.ingredient_id,
        !ingredient.is_low,
      );
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Vorratsstatus konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSaving(null);
    }
  }

  async function removeIngredient(ingredient: PantryIngredient) {
    if (
      !window.confirm(
        `${ingredient.name} nur aus dem Vorrat entfernen? Die Zutat selbst bleibt erhalten.`,
      )
    ) {
      return;
    }
    setSaving(`ingredient:${ingredient.ingredient_id}`);
    setError(null);
    setMessage(null);
    try {
      await removeAlwaysAvailableIngredient(ingredient.ingredient_id);
      setMessage(`${ingredient.name} wurde aus dem Vorrat entfernt.`);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(cause, "Die Zutat konnte nicht entfernt werden."),
      );
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="pantry-page">
      <header className="pantry-heading">
        <p className="eyebrow">GUT VERSORGT</p>
        <h1>Vorrat</h1>
        <p className="intro">
          Behalte deine Immer-da-Zutaten im Blick. Mengenverwaltung ist hier
          noch nicht enthalten.
        </p>
      </header>

      <section
        className="pantry-add-section"
        aria-labelledby="pantry-add-title"
      >
        <h2 id="pantry-add-title">Zutat hinzufügen</h2>
        <form className="pantry-add-form" onSubmit={submitIngredient}>
          <label className="form-field" htmlFor="pantry-new-ingredient">
            Zutatenname
            <input
              id="pantry-new-ingredient"
              autoComplete="off"
              maxLength={200}
              value={newIngredientName}
              onChange={(event) => {
                setNewIngredientName(event.target.value);
                setSuggestions([]);
              }}
            />
          </label>
          <button
            className="button button-primary"
            disabled={saving !== null}
            type="submit"
          >
            Hinzufügen
          </button>
        </form>
        {suggestions.length > 0 && (
          <ul className="pantry-suggestions" aria-label="Zutatvorschläge">
            {suggestions.map((suggestion) => {
              const alreadyInPantry = existingNames.has(
                suggestion.name.toLocaleLowerCase("de-DE"),
              );
              return (
                <li key={suggestion.id}>
                  <button
                    disabled={saving !== null}
                    type="button"
                    onClick={() => void addIngredient(suggestion.name)}
                  >
                    <span>{suggestion.name}</span>
                    <small>
                      {alreadyInPantry
                        ? "Bereits im Vorrat · Status bleibt erhalten"
                        : "Vorhandene Zutat übernehmen"}
                    </small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="pantry-message" role="status">
          {message}
        </p>
      )}

      <section
        className="pantry-list-section"
        aria-labelledby="pantry-list-title"
      >
        <div className="pantry-list-heading">
          <h2 id="pantry-list-title">Immer da</h2>
          <label className="pantry-search">
            <span>Vorrat durchsuchen</span>
            <input
              type="search"
              value={pantrySearch}
              onChange={(event) => setPantrySearch(event.target.value)}
              placeholder="Zutat oder Kategorie"
            />
          </label>
        </div>
        {isLoading ? (
          <p className="empty-state">Vorrat wird geladen …</p>
        ) : ingredients.length === 0 ? (
          <p className="empty-state">
            Noch keine Immer-da-Zutaten. Füge oben eine Zutat hinzu.
          </p>
        ) : groups.length === 0 ? (
          <p className="empty-state">Keine passenden Vorratszutaten.</p>
        ) : (
          <div className="pantry-groups">
            {groups.map(([category, items]) => (
              <section className="pantry-group" key={category}>
                <h3>{category}</h3>
                <ul>
                  {items.map((ingredient) => (
                    <li key={ingredient.ingredient_id}>
                      <div className="pantry-item-name">
                        <strong>{ingredient.name}</strong>
                        <span
                          className={
                            ingredient.is_low
                              ? "pantry-status pantry-status-low"
                              : "pantry-status"
                          }
                        >
                          {ingredient.is_low ? "Fast leer" : "Vorhanden"}
                        </span>
                      </div>
                      <div className="pantry-item-actions">
                        <button
                          className="pantry-action"
                          aria-label={`${ingredient.is_low ? "Wieder aufgefüllt" : "Fast leer"}: ${ingredient.name}`}
                          disabled={saving !== null}
                          type="button"
                          onClick={() => void updateLowStatus(ingredient)}
                        >
                          {ingredient.is_low
                            ? "Wieder aufgefüllt"
                            : "Fast leer"}
                        </button>
                        <button
                          className="pantry-action pantry-action-remove"
                          aria-label={`${ingredient.name} aus dem Vorrat entfernen`}
                          disabled={saving !== null}
                          type="button"
                          onClick={() => void removeIngredient(ingredient)}
                        >
                          Entfernen
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}

export default PantryPage;
