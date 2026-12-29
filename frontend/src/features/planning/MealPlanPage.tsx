import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  createMealPlanEntry,
  deleteMealPlanEntry,
  getMealPlan,
  updateMealPlanEntry,
} from "../../api/mealPlan";
import { listRecipes } from "../../api/recipes";
import type {
  MealCourse,
  MealPlanEntry,
  MealPlanEntryInput,
  MealPlanWeek,
  MealType,
} from "../../types/mealPlan";
import type { RecipeSummary } from "../../types/recipe";
import { formatAmount } from "../../utils/formatAmount";
import {
  formatDateInput,
  formatDayName,
  formatShortDate,
  formatShortDayName,
  formatWeekRange,
  mondayOf,
  shiftWeek,
  weekDates,
} from "./week";

const meals: { type: MealType; label: string }[] = [
  { type: "breakfast", label: "Frühstück" },
  { type: "lunch", label: "Mittagessen" },
  { type: "afternoon", label: "Kaffee & Kuchen (16 Uhr)" },
  { type: "dinner", label: "Abendessen" },
];

const courses: { type: MealCourse; label: string }[] = [
  { type: "starter", label: "Vorspeise" },
  { type: "main", label: "Hauptgang" },
  { type: "side", label: "Beilage" },
  { type: "dessert", label: "Nachtisch" },
];

function messageFromError(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

function MealPlanPage() {
  const [weekStart, setWeekStart] = useState(() =>
    formatDateInput(mondayOf(new Date())),
  );
  const [selectedDate, setSelectedDate] = useState(weekStart);
  const [plan, setPlan] = useState<MealPlanWeek | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [adding, setAdding] = useState<{ date: string; meal: MealType } | null>(
    null,
  );
  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeOptions, setRecipeOptions] = useState<RecipeSummary[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [plannedServings, setPlannedServings] = useState("2");
  const [course, setCourse] = useState<MealCourse | "">("");
  const [notes, setNotes] = useState("");

  const days = useMemo(() => weekDates(weekStart), [weekStart]);
  const todayWeekStart = formatDateInput(mondayOf(new Date()));
  const hasCurrentWeekPlan = plan?.week_start === weekStart;
  const isLoading = !hasCurrentWeekPlan && !error;

  useEffect(() => {
    const controller = new AbortController();
    getMealPlan(weekStart, controller.signal)
      .then((result) => {
        setPlan(result);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            messageFromError(cause, "Die Woche konnte nicht geladen werden."),
          );
        }
      });
    return () => controller.abort();
  }, [weekStart, refreshVersion]);

  useEffect(() => {
    if (!adding) {
      return;
    }
    const controller = new AbortController();
    listRecipes(recipeSearch, 1, "", "", controller.signal, 100)
      .then((result) => setRecipeOptions(result.items))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            messageFromError(cause, "Rezepte konnten nicht geladen werden."),
          );
        }
      });
    return () => controller.abort();
  }, [adding, recipeSearch]);

  function beginAdding(date: string, meal: MealType) {
    setAdding({ date, meal });
    setRecipeSearch("");
    setSelectedRecipeId("");
    setPlannedServings("2");
    setCourse("");
    setNotes("");
    setError(null);
  }

  function changeWeek(nextWeekStart: string) {
    setError(null);
    setWeekStart(nextWeekStart);
  }

  async function saveNewEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recipe = recipeOptions.find(
      (option) => String(option.id) === selectedRecipeId,
    );
    const servings = Number(plannedServings);
    if (
      !adding ||
      !recipe ||
      !Number.isInteger(servings) ||
      servings < 1 ||
      servings > 100
    ) {
      setError("Bitte wähle ein Rezept und gib 1 bis 100 Portionen an.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createMealPlanEntry({
        recipe_id: recipe.id,
        planned_date: adding.date,
        meal_type: adding.meal,
        course: course || null,
        planned_servings: servings,
        notes: notes.trim() || null,
      });
      setAdding(null);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Planeintrag konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveEntry(
    id: number,
    input: MealPlanEntryInput,
  ): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await updateMealPlanEntry(id, input);
      setRefreshVersion((version) => version + 1);
      return true;
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Planeintrag konnte nicht geändert werden.",
        ),
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(id: number): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      await deleteMealPlanEntry(id);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Planeintrag konnte nicht entfernt werden.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  const entries = hasCurrentWeekPlan && plan ? plan.entries : [];
  const activeDate = days.some((day) => formatDateInput(day) === selectedDate)
    ? selectedDate
    : weekStart;

  return (
    <section className="meal-planner-page">
      <div className="meal-planner-heading">
        <div>
          <p className="eyebrow">DEINE WOCHE</p>
          <h1>Wochenplan</h1>
          <p className="intro">
            Plane deine Mahlzeiten und passe jede Portion an deinen Haushalt an.
          </p>
        </div>
        <Link className="button button-secondary" to="/rezepte">
          Rezepte ansehen
        </Link>
      </div>

      <div className="week-toolbar">
        <button
          className="button button-secondary"
          type="button"
          aria-label="Vorherige Woche"
          onClick={() => changeWeek(shiftWeek(weekStart, -1))}
        >
          ←
        </button>
        <div className="week-toolbar-label">
          <strong>{formatWeekRange(weekStart)}</strong>
          <button
            className="text-button"
            type="button"
            disabled={weekStart === todayWeekStart}
            onClick={() => changeWeek(todayWeekStart)}
          >
            Heute
          </button>
        </div>
        <button
          className="button button-secondary"
          type="button"
          aria-label="Nächste Woche"
          onClick={() => changeWeek(shiftWeek(weekStart, 1))}
        >
          →
        </button>
      </div>

      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
          {!hasCurrentWeekPlan && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setError(null);
                setRefreshVersion((version) => version + 1);
              }}
            >
              Erneut versuchen
            </button>
          )}
        </p>
      )}
      {isLoading && <p className="empty-state">Wochenplan wird geladen …</p>}
      {hasCurrentWeekPlan && plan && (
        <>
          <nav className="mobile-week-days" aria-label="Wochentag auswählen">
            {days.map((day) => {
              const date = formatDateInput(day);
              const count = entries.filter(
                (entry) => entry.planned_date === date,
              ).length;
              return (
                <button
                  key={date}
                  className={activeDate === date ? "selected" : ""}
                  type="button"
                  aria-pressed={activeDate === date}
                  onClick={() => setSelectedDate(date)}
                >
                  <span>{formatShortDayName(day)}</span>
                  <strong>{day.getDate()}</strong>
                  {count > 0 && <small>{count}</small>}
                </button>
              );
            })}
          </nav>
          <div className="week-calendar-scroll">
            <div className="week-calendar">
              {days.map((day) => {
                const date = formatDateInput(day);
                return (
                  <section
                    className={`week-day ${activeDate === date ? "week-day-selected" : ""}`}
                    key={date}
                    aria-label={formatDayName(day)}
                  >
                    <header className="week-day-heading">
                      <strong>{formatDayName(day)}</strong>
                      <time dateTime={date}>{formatShortDate(day)}</time>
                    </header>
                    {meals.map((meal) => {
                      const slotEntries = entries.filter(
                        (entry) =>
                          entry.planned_date === date &&
                          entry.meal_type === meal.type,
                      );
                      return (
                        <section className="meal-slot" key={meal.type}>
                          <div className="meal-slot-heading">
                            <h2>{meal.label}</h2>
                            {slotEntries.length > 0 && (
                              <span>{slotEntries.length}</span>
                            )}
                          </div>
                          {slotEntries.map((entry) => (
                            <MealPlanCard
                              key={`${entry.id}-${entry.planned_date}-${entry.meal_type}-${entry.course ?? ""}-${entry.planned_servings}-${entry.notes ?? ""}`}
                              entry={entry}
                              disabled={saving}
                              onSave={saveEntry}
                              onRemove={removeEntry}
                            />
                          ))}
                          {adding?.date === date &&
                          adding.meal === meal.type ? (
                            <form
                              className="meal-add-form"
                              onSubmit={saveNewEntry}
                            >
                              <label className="form-field">
                                Rezept suchen
                                <input
                                  autoComplete="off"
                                  type="search"
                                  value={recipeSearch}
                                  onChange={(event) => {
                                    setRecipeSearch(event.target.value);
                                    setSelectedRecipeId("");
                                  }}
                                  placeholder="Name oder Zutat"
                                />
                              </label>
                              <label className="form-field">
                                Rezept
                                <select
                                  value={selectedRecipeId}
                                  onChange={(event) => {
                                    const nextId = event.target.value;
                                    setSelectedRecipeId(nextId);
                                    const selected = recipeOptions.find(
                                      (recipe) => String(recipe.id) === nextId,
                                    );
                                    if (selected) {
                                      setPlannedServings(
                                        String(selected.base_servings),
                                      );
                                    }
                                  }}
                                  required
                                >
                                  <option value="">Rezept auswählen</option>
                                  {recipeOptions.map((recipe) => (
                                    <option key={recipe.id} value={recipe.id}>
                                      {recipe.title}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {recipeOptions.length === 0 && (
                                <p className="meal-add-empty">
                                  Keine passenden aktiven Rezepte.{" "}
                                  <Link to="/rezepte/neu">
                                    Rezept erstellen
                                  </Link>
                                </p>
                              )}
                              <label className="form-field">
                                Gang (optional)
                                <select
                                  value={course}
                                  onChange={(event) =>
                                    setCourse(
                                      event.target.value as MealCourse | "",
                                    )
                                  }
                                >
                                  <option value="">Kein Gang</option>
                                  {courses.map((item) => (
                                    <option key={item.type} value={item.type}>
                                      {item.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="form-field">
                                Portionen
                                <input
                                  type="number"
                                  min="1"
                                  max="100"
                                  value={plannedServings}
                                  onChange={(event) =>
                                    setPlannedServings(event.target.value)
                                  }
                                  required
                                />
                              </label>
                              <label className="form-field">
                                Notiz
                                <textarea
                                  rows={2}
                                  value={notes}
                                  onChange={(event) =>
                                    setNotes(event.target.value)
                                  }
                                />
                              </label>
                              <div className="meal-form-actions">
                                <button
                                  className="button button-primary"
                                  type="submit"
                                  disabled={saving}
                                >
                                  Einplanen
                                </button>
                                <button
                                  className="text-button"
                                  type="button"
                                  onClick={() => setAdding(null)}
                                >
                                  Abbrechen
                                </button>
                              </div>
                            </form>
                          ) : (
                            <button
                              className="add-meal-button"
                              type="button"
                              onClick={() => beginAdding(date, meal.type)}
                            >
                              + Rezept hinzufügen
                            </button>
                          )}
                        </section>
                      );
                    })}
                  </section>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

interface MealPlanCardProps {
  entry: MealPlanEntry;
  disabled: boolean;
  onSave: (id: number, input: MealPlanEntryInput) => Promise<boolean>;
  onRemove: (id: number) => Promise<void>;
}

function MealPlanCard({
  entry,
  disabled,
  onSave,
  onRemove,
}: MealPlanCardProps) {
  const [editing, setEditing] = useState(false);
  const [plannedDate, setPlannedDate] = useState(entry.planned_date);
  const [mealType, setMealType] = useState<MealType>(entry.meal_type);
  const [course, setCourse] = useState<MealCourse | "">(entry.course ?? "");
  const [servings, setServings] = useState(String(entry.planned_servings));
  const [notes, setNotes] = useState(entry.notes ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [servingsError, setServingsError] = useState<string | null>(null);

  async function saveChanges(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const servingsNumber = Number(servings);
    if (
      !Number.isInteger(servingsNumber) ||
      servingsNumber < 1 ||
      servingsNumber > 100
    ) {
      setValidationError("Bitte gib 1 bis 100 Portionen an.");
      return;
    }
    setValidationError(null);
    const saved = await onSave(entry.id, {
      recipe_id: entry.recipe_id,
      planned_date: plannedDate,
      meal_type: mealType,
      course: course || null,
      planned_servings: servingsNumber,
      notes: notes.trim() || null,
    });
    if (saved) {
      setEditing(false);
    }
  }

  if (editing) {
    return (
      <form
        className="planned-meal-card planned-meal-edit"
        onSubmit={saveChanges}
      >
        <strong>{entry.recipe_title}</strong>
        <label className="form-field">
          Tag
          <input
            type="date"
            value={plannedDate}
            onChange={(event) => setPlannedDate(event.target.value)}
            required
          />
        </label>
        <label className="form-field">
          Mahlzeit
          <select
            value={mealType}
            onChange={(event) => setMealType(event.target.value as MealType)}
          >
            {meals.map((meal) => (
              <option key={meal.type} value={meal.type}>
                {meal.label}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          Gang (optional)
          <select
            value={course}
            onChange={(event) =>
              setCourse(event.target.value as MealCourse | "")
            }
          >
            <option value="">Kein Gang</option>
            {courses.map((item) => (
              <option key={item.type} value={item.type}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          Portionen
          <input
            type="number"
            min="1"
            max="100"
            value={servings}
            onChange={(event) => setServings(event.target.value)}
            required
          />
        </label>
        <label className="form-field">
          Notiz
          <textarea
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        {validationError && (
          <small className="field-error" role="alert">
            {validationError}
          </small>
        )}
        <div className="meal-form-actions">
          <button
            className="button button-primary"
            type="submit"
            disabled={disabled}
          >
            Speichern
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => setEditing(false)}
          >
            Abbrechen
          </button>
        </div>
      </form>
    );
  }

  return (
    <article className="planned-meal-card">
      <Link to={`/rezepte/${entry.recipe_id}`} className="planned-meal-title">
        {entry.recipe_title}
      </Link>
      {entry.recipe_is_archived && (
        <span className="archived-badge">Archiviert</span>
      )}
      {entry.course && (
        <span className="planned-meal-course">
          {courses.find((item) => item.type === entry.course)?.label}
        </span>
      )}
      <label className="planned-servings">
        Portionen
        <input
          aria-label={`Portionen für ${entry.recipe_title}`}
          type="number"
          min="1"
          max="100"
          value={servings}
          disabled={disabled}
          onChange={(event) => {
            setServings(event.target.value);
            setServingsError(null);
          }}
          onBlur={() => {
            const value = Number(servings);
            if (!Number.isInteger(value) || value < 1 || value > 100) {
              setServings(String(entry.planned_servings));
              setServingsError("Bitte gib 1 bis 100 Portionen an.");
              return;
            }
            setServingsError(null);
            if (value !== entry.planned_servings) {
              void onSave(entry.id, {
                recipe_id: entry.recipe_id,
                planned_date: entry.planned_date,
                meal_type: entry.meal_type,
                course: entry.course,
                planned_servings: value,
                notes: entry.notes,
              });
            }
          }}
        />
      </label>
      {servingsError && (
        <small className="field-error" role="alert">
          {servingsError}
        </small>
      )}
      <ul className="planned-ingredients">
        {entry.ingredients.slice(0, 3).map((ingredient) => (
          <li key={`${ingredient.position}-${ingredient.name}`}>
            {[
              formatAmount(ingredient.amount),
              ingredient.amount_text,
              ingredient.unit,
            ]
              .filter(Boolean)
              .join(" ")}{" "}
            {ingredient.name}
          </li>
        ))}
        {entry.ingredients.length > 3 && (
          <li>+ {entry.ingredients.length - 3} weitere Zutaten</li>
        )}
      </ul>
      {entry.notes && <p className="planned-meal-notes">{entry.notes}</p>}
      <div className="planned-meal-actions">
        <button
          className="text-button"
          type="button"
          disabled={disabled}
          onClick={() => setEditing(true)}
        >
          Bearbeiten
        </button>
        <button
          className="text-button danger-text"
          type="button"
          disabled={disabled}
          onClick={() => void onRemove(entry.id)}
        >
          Entfernen
        </button>
      </div>
    </article>
  );
}

export default MealPlanPage;
