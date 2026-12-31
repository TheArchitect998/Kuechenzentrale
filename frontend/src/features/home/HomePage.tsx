import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { getMealPlan } from "../../api/mealPlan";
import { getPantryIngredients } from "../../api/pantry";
import { getShoppingList } from "../../api/shopping";
import { compareMealEntries, courses, meals } from "../planning/meals";
import { formatDateInput, mondayOf, parseDateInput } from "../planning/week";

/** Lokales Datum des Geräts; wechselt auch bei offener Seite um Mitternacht. */
function useToday(): string {
  const [today, setToday] = useState(() => formatDateInput(new Date()));
  useEffect(() => {
    const update = () => setToday(formatDateInput(new Date()));
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    const timer = window.setTimeout(update, midnight.getTime() - now.getTime());
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [today]);
  return today;
}

function HomeBlock<T>({
  title,
  to,
  linkLabel,
  load,
  children,
}: {
  title: string;
  to: string;
  linkLabel: string;
  load: (signal: AbortSignal) => Promise<T>;
  children: (data: T) => ReactNode;
}) {
  const [result, setResult] = useState<{
    load: typeof load;
    data?: T;
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ load, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ load, failed: true });
      });
    return () => controller.abort();
  }, [load]);
  const current = result?.load === load ? result : null;

  return (
    <article className="home-card" aria-label={title}>
      <h2>{title}</h2>
      {!current ? (
        <p>Wird geladen …</p>
      ) : current.failed ? (
        <p className="form-message form-message-error" role="alert">
          Konnte nicht geladen werden.
        </p>
      ) : (
        children(current.data as T)
      )}
      <NavLink className="text-link" to={to}>
        {linkLabel} <span aria-hidden="true">→</span>
      </NavLink>
    </article>
  );
}

export default function HomePage({
  householdName,
}: {
  householdName: string | null;
}) {
  const today = useToday();
  const weekStart = formatDateInput(mondayOf(parseDateInput(today)));

  const loadMeals = useCallback(
    async (signal: AbortSignal) => {
      const plan = await getMealPlan(weekStart, signal);
      return plan.entries
        .filter((entry) => entry.planned_date === today)
        .sort(compareMealEntries);
    },
    [today, weekStart],
  );
  const loadOpenCount = useCallback(
    async (signal: AbortSignal) => {
      const list = await getShoppingList(weekStart, signal);
      return list.items.filter((item) => !item.checked).length;
    },
    [weekStart],
  );
  const loadLowIngredients = useCallback(async (signal: AbortSignal) => {
    const ingredients = await getPantryIngredients(signal);
    return ingredients.filter((ingredient) => ingredient.is_low);
  }, []);

  return (
    <section className="welcome">
      <p className="eyebrow">DEINE KÜCHE HEUTE</p>
      <h1>{householdName ? `Willkommen, ${householdName}` : "Willkommen"}</h1>
      <p className="intro">
        Sammle deine Lieblingsrezepte, plane entspannt voraus und behalte den
        Einkauf ganz einfach im Blick.
      </p>
      <div className="welcome-actions">
        <NavLink className="button button-primary" to="/wochenplan">
          Woche planen <span aria-hidden="true">→</span>
        </NavLink>
        <NavLink className="button button-secondary" to="/rezepte">
          Rezepte ansehen
        </NavLink>
      </div>
      <div className="home-grid">
        <HomeBlock
          title="Heute auf dem Plan"
          to="/wochenplan"
          linkLabel="Zum Wochenplan"
          load={loadMeals}
        >
          {(entries) =>
            entries.length === 0 ? (
              <p>Für heute ist nichts geplant.</p>
            ) : (
              <ul>
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <small>
                      {[
                        meals.find((meal) => meal.type === entry.meal_type)
                          ?.label,
                        courses.find((course) => course.type === entry.course)
                          ?.label,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    <span>{entry.recipe_title}</span>
                  </li>
                ))}
              </ul>
            )
          }
        </HomeBlock>
        <HomeBlock
          title="Einkauf diese Woche"
          to="/einkauf"
          linkLabel="Zur Einkaufsliste"
          load={loadOpenCount}
        >
          {(count) =>
            count === 0 ? (
              <p>Diese Woche ist nichts offen.</p>
            ) : (
              <p>
                <strong className="home-count">{count}</strong> Artikel offen
              </p>
            )
          }
        </HomeBlock>
        <HomeBlock
          title="Fast leer im Vorrat"
          to="/vorrat"
          linkLabel="Zum Vorrat"
          load={loadLowIngredients}
        >
          {(ingredients) =>
            ingredients.length === 0 ? (
              <p>Nichts ist fast leer.</p>
            ) : (
              <ul>
                {ingredients.map((ingredient) => (
                  <li key={ingredient.ingredient_id}>{ingredient.name}</li>
                ))}
              </ul>
            )
          }
        </HomeBlock>
      </div>
    </section>
  );
}
