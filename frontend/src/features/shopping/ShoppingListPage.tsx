import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  createManualShoppingItem,
  deleteManualShoppingItem,
  getShoppingList,
  removeAlwaysAvailableIngredient,
  setAlwaysAvailableIngredient,
  updateManualShoppingItem,
  updateShoppingItem,
  updateShoppingSelection,
} from "../../api/shopping";
import { downloadTransfer, uploadTransfer } from "../../api/transfer";
import type {
  ShoppingItemUpdate,
  ShoppingList,
  ShoppingListItem,
} from "../../types/shopping";
import { formatAmount } from "../../utils/formatAmount";
import {
  createShoppingListPdf,
  shareOrDownloadShoppingPdf,
  shoppingItemQuantity,
} from "./shoppingPdf";
import {
  formatDateInput,
  formatShortDate,
  formatShortDayName,
  formatWeekRange,
  mondayOf,
  shiftWeek,
  weekDates,
} from "../planning/week";

type ItemFilter = "all" | "open" | "checked";

function messageFromError(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

function ShoppingListPage() {
  const [weekStart, setWeekStart] = useState(() =>
    formatDateInput(mondayOf(new Date())),
  );
  const [selectedDates, setSelectedDates] = useState(() =>
    weekDates(weekStart).map(formatDateInput),
  );
  const [shoppingList, setShoppingList] = useState<ShoppingList | null>(null);
  const [filter, setFilter] = useState<ItemFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [transferMessage, setTransferMessage] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [manualName, setManualName] = useState("");
  const [manualQuantity, setManualQuantity] = useState("");
  const [manualUnit, setManualUnit] = useState("");
  const [manualCategory, setManualCategory] = useState("");

  const datesKey = selectedDates.join("|");
  const displayedWeekDates = useMemo(() => weekDates(weekStart), [weekStart]);
  const isCurrentList =
    shoppingList?.week_start === weekStart &&
    shoppingList.selected_dates.join("|") === datesKey;

  useEffect(() => {
    const controller = new AbortController();
    getShoppingList(weekStart, controller.signal)
      .then((result) => {
        setShoppingList(result);
        setSelectedDates(result.selected_dates);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            messageFromError(
              cause,
              "Die Einkaufsliste konnte nicht geladen werden.",
            ),
          );
        }
      });
    return () => controller.abort();
  }, [weekStart, refreshVersion]);

  const items = isCurrentList ? shoppingList.items : [];
  const openItems = items.filter((item) => !item.checked);
  const openGroupedItems = openItems.reduce<Record<string, ShoppingListItem[]>>(
    (groups, item) => {
      (groups[item.category] ??= []).push(item);
      return groups;
    },
    {},
  );
  const sortedOpenCategories = Object.entries(openGroupedItems).sort(
    ([left], [right]) => left.localeCompare(right, "de"),
  );
  const visibleItems = items.filter((item) => {
    if (filter === "open" && item.checked) {
      return false;
    }
    if (filter === "checked" && !item.checked) {
      return false;
    }
    return true;
  });
  const groupedItems = visibleItems.reduce<Record<string, ShoppingListItem[]>>(
    (groups, item) => {
      (groups[item.category] ??= []).push(item);
      return groups;
    },
    {},
  );
  const sortedCategories = Object.entries(groupedItems).sort(
    ([left], [right]) => left.localeCompare(right, "de"),
  );
  const checkedCount = items.filter((item) => item.checked).length;
  const isLoading = !isCurrentList && !error;

  function changeWeek(nextWeekStart: string) {
    setWeekStart(nextWeekStart);
    setSelectedDates(weekDates(nextWeekStart).map(formatDateInput));
    setError(null);
    setTransferMessage(null);
  }

  async function toggleDate(date: string) {
    const nextDates = selectedDates.includes(date)
      ? selectedDates.length > 1
        ? selectedDates.filter((day) => day !== date)
        : selectedDates
      : [...selectedDates, date].sort();
    if (nextDates === selectedDates) {
      return;
    }
    setSelectedDates(nextDates);
    setSavingItem("selection");
    setError(null);
    try {
      await updateShoppingSelection(weekStart, nextDates);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setSelectedDates(shoppingList?.selected_dates ?? selectedDates);
      setError(
        messageFromError(
          cause,
          "Die Tagesauswahl konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSavingItem(null);
    }
  }

  async function saveItem(
    item: ShoppingListItem,
    update: Omit<ShoppingItemUpdate, "item_key">,
  ) {
    setSavingItem(item.id);
    setError(null);
    try {
      if (item.manual) {
        const stateId = Number(item.id.slice("manual:".length));
        await updateManualShoppingItem(weekStart, stateId, update);
      } else {
        await updateShoppingItem(weekStart, {
          item_key: item.item_key,
          ...update,
        });
      }
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Einkaufseintrag konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSavingItem(null);
    }
  }

  async function saveAlwaysAvailable(ingredientId: number, isLow: boolean) {
    setSavingItem(`always:${ingredientId}`);
    setError(null);
    try {
      await setAlwaysAvailableIngredient(ingredientId, isLow);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Immer-da-Status konnte nicht gespeichert werden.",
        ),
      );
    } finally {
      setSavingItem(null);
    }
  }

  async function unmarkAlwaysAvailable(ingredientId: number) {
    setSavingItem(`always:${ingredientId}`);
    setError(null);
    try {
      await removeAlwaysAvailableIngredient(ingredientId);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Die Immer-da-Zutat konnte nicht entfernt werden.",
        ),
      );
    } finally {
      setSavingItem(null);
    }
  }

  async function saveQuantity(item: ShoppingListItem, value: string) {
    const quantity = value.trim();
    if (!quantity) {
      await saveItem(item, {
        amount_override: null,
        amount_text_override: null,
      });
      return;
    }
    const normalized = quantity.replace(",", ".");
    if (/^\d+(?:\.\d{1,6})?$/.test(normalized) && Number(normalized) > 0) {
      await saveItem(item, {
        amount_override: normalized,
        amount_text_override: null,
      });
    } else {
      await saveItem(item, {
        amount_override: null,
        amount_text_override: quantity,
      });
    }
  }

  async function addManualItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = manualName.trim();
    if (!name) {
      setError("Bitte gib einen Namen für den Einkaufseintrag ein.");
      return;
    }
    const quantity = manualQuantity.trim();
    const normalized = quantity.replace(",", ".");
    const numericQuantity =
      /^\d+(?:\.\d{1,6})?$/.test(normalized) && Number(normalized) > 0;
    setSavingItem("manual:new");
    setError(null);
    try {
      await createManualShoppingItem(weekStart, {
        name,
        amount: numericQuantity ? normalized : null,
        amount_text: quantity && !numericQuantity ? quantity : null,
        unit: manualUnit.trim() || null,
        category_override: manualCategory || null,
      });
      setManualName("");
      setManualQuantity("");
      setManualUnit("");
      setManualCategory("");
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Einkaufseintrag konnte nicht hinzugefügt werden.",
        ),
      );
    } finally {
      setSavingItem(null);
    }
  }

  async function removeManualItem(item: ShoppingListItem) {
    if (!window.confirm(`"${item.name}" wirklich aus der Liste entfernen?`)) {
      return;
    }
    const stateId = Number(item.id.slice("manual:".length));
    setSavingItem(item.id);
    setError(null);
    try {
      await deleteManualShoppingItem(weekStart, stateId);
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(
        messageFromError(
          cause,
          "Der Einkaufseintrag konnte nicht entfernt werden.",
        ),
      );
    } finally {
      setSavingItem(null);
    }
  }

  function printList() {
    window.print();
  }

  async function shareList() {
    try {
      const pdf = await createShoppingListPdf(weekStart, openItems);
      await shareOrDownloadShoppingPdf(pdf, weekStart);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        return;
      }
      setError(
        messageFromError(
          cause,
          "Die Einkaufsliste konnte nicht geteilt werden.",
        ),
      );
    }
  }

  async function exportList() {
    try {
      await downloadTransfer(
        `/shopping/${weekStart}`,
        `einkauf-${weekStart}.json`,
      );
      setError(null);
    } catch (cause) {
      setError(messageFromError(cause, "Export fehlgeschlagen."));
    }
  }

  async function importList(file: File) {
    setSavingItem("import");
    setError(null);
    setTransferMessage(null);
    try {
      const result = await uploadTransfer<{ imported: number }>(
        `/shopping/${weekStart}`,
        file,
      );
      setTransferMessage(
        `${result.imported} Positionen zur Einkaufsliste hinzugefügt.`,
      );
      setRefreshVersion((version) => version + 1);
    } catch (cause) {
      setError(messageFromError(cause, "Import fehlgeschlagen."));
    } finally {
      setSavingItem(null);
    }
  }

  const todayWeekStart = formatDateInput(mondayOf(new Date()));
  return (
    <section className="shopping-page">
      {isCurrentList && (
        <div className="shopping-print-actions">
          <button
            className="button button-secondary"
            type="button"
            onClick={printList}
          >
            Drucken
          </button>
          <button
            className="button button-primary"
            type="button"
            onClick={() => void shareList()}
          >
            Als PDF teilen
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => void exportList()}
          >
            JSON exportieren
          </button>
          <label className="button button-secondary">
            JSON importieren
            <input
              className="visually-hidden"
              type="file"
              accept=".json,application/json"
              disabled={savingItem !== null}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void importList(file);
              }}
            />
          </label>
        </div>
      )}
      {isCurrentList && (
        <section className="shopping-print-sheet" aria-hidden="true">
          <div className="shopping-print-brand">
            Küchenzentrale
            <span>Rezepte, Wochenplan, Einkauf und Vorrat</span>
          </div>
          <h1>Einkaufsliste</h1>
          <p>Woche {formatWeekRange(weekStart)}</p>
          <p>
            {openItems.length} offene{" "}
            {openItems.length === 1 ? "Position" : "Positionen"}
          </p>
          {sortedOpenCategories.length > 0 ? (
            sortedOpenCategories.map(([category, categoryItems]) => (
              <section className="shopping-print-group" key={category}>
                <h2>{category}</h2>
                <ul>
                  {categoryItems.map((item) => (
                    <li key={item.id}>
                      <span
                        className="shopping-print-checkbox"
                        aria-hidden="true"
                      />
                      <span className="shopping-print-name">{item.name}</span>
                      <strong>{shoppingItemQuantity(item)}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <p>Keine offenen Artikel.</p>
          )}
        </section>
      )}
      <div className="shopping-page-heading">
        <div>
          <p className="eyebrow">GUT VORBEREITET</p>
          <h1>Wocheneinkauf</h1>
          <p className="intro">
            Zutaten aus deinem Wochenplan gesammelt an einem Ort.
          </p>
        </div>
        <div className="shopping-progress" aria-live="polite">
          <strong>
            {checkedCount} / {items.length}
          </strong>
          <span>erledigt</span>
        </div>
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

      <section
        className="shopping-day-picker"
        aria-label="Einkaufstage auswählen"
      >
        <div className="shopping-section-heading">
          <h2>Tage berücksichtigen</h2>
          <span>{selectedDates.length} von 7 ausgewählt</span>
        </div>
        <div className="shopping-day-buttons">
          {displayedWeekDates.map((day) => {
            const date = formatDateInput(day);
            const selected = selectedDates.includes(date);
            return (
              <button
                key={date}
                className={selected ? "shopping-day selected" : "shopping-day"}
                type="button"
                aria-pressed={selected}
                disabled={
                  savingItem !== null ||
                  (selected && selectedDates.length === 1)
                }
                onClick={() => void toggleDate(date)}
              >
                <span>{formatShortDayName(day)}</span>
                <strong>{day.getDate()}</strong>
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
          {!isCurrentList && (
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
      {transferMessage && <p role="status">{transferMessage}</p>}
      {isLoading && <p className="empty-state">Einkaufsliste wird geladen …</p>}
      {isCurrentList && (
        <>
          <section className="shopping-list-section">
            <div className="shopping-section-heading">
              <h2>Einkaufsliste</h2>
              <div className="shopping-filters" aria-label="Liste filtern">
                {(
                  [
                    ["all", "Alle"],
                    ["open", "Offen"],
                    ["checked", "Erledigt"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    className={filter === value ? "selected" : ""}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {items.length === 0 ? (
              <p className="empty-state">
                Für die ausgewählten Tage sind keine Rezepte eingeplant.
              </p>
            ) : visibleItems.length === 0 ? (
              <p className="empty-state">Keine Einträge in diesem Filter.</p>
            ) : (
              <div className="shopping-groups">
                {sortedCategories.map(([category, categoryItems]) => (
                  <section className="shopping-group" key={category}>
                    <h3>{category}</h3>
                    <ul>
                      {categoryItems.map((item) => (
                        <li
                          className={`shopping-item ${item.checked ? "shopping-item-checked" : ""}`}
                          key={item.id}
                        >
                          <label className="shopping-item-check">
                            <input
                              aria-label={`${item.name} erledigt`}
                              checked={item.checked}
                              disabled={savingItem !== null}
                              type="checkbox"
                              onChange={(event) =>
                                void saveItem(item, {
                                  checked: event.target.checked,
                                })
                              }
                            />
                            <span
                              className="shopping-checkbox"
                              aria-hidden="true"
                            />
                          </label>
                          <div className="shopping-item-main">
                            <div className="shopping-item-heading">
                              <strong>{item.name}</strong>
                              {item.manual && (
                                <span className="manual-badge">Manuell</span>
                              )}
                              {item.ingredient_id !== null && !item.manual && (
                                <button
                                  className="shopping-always-action"
                                  type="button"
                                  disabled={savingItem !== null}
                                  onClick={() => {
                                    if (item.ingredient_id !== null) {
                                      if (item.is_always_available) {
                                        void unmarkAlwaysAvailable(
                                          item.ingredient_id,
                                        );
                                      } else {
                                        void saveAlwaysAvailable(
                                          item.ingredient_id,
                                          false,
                                        );
                                      }
                                    }
                                  }}
                                >
                                  {item.is_always_available
                                    ? "Entmarkieren"
                                    : "Immer da"}
                                </button>
                              )}
                            </div>
                            <div className="shopping-item-editors">
                              <label>
                                <span className="visually-hidden">
                                  Menge für {item.name}
                                </span>
                                <input
                                  key={`${item.id}:${item.amount ?? ""}:${item.amount_text ?? ""}`}
                                  aria-label={`Menge für ${item.name}`}
                                  defaultValue={
                                    item.amount !== null
                                      ? formatAmount(item.amount)
                                      : (item.amount_text ?? "")
                                  }
                                  disabled={savingItem !== null}
                                  inputMode="decimal"
                                  onBlur={(event) =>
                                    void saveQuantity(
                                      item,
                                      event.currentTarget.value,
                                    )
                                  }
                                />
                              </label>
                              <label>
                                <span className="visually-hidden">
                                  Einheit für {item.name}
                                </span>
                                <input
                                  key={`${item.id}:${item.unit ?? ""}`}
                                  aria-label={`Einheit für ${item.name}`}
                                  defaultValue={item.unit ?? ""}
                                  disabled={savingItem !== null}
                                  placeholder="Einheit"
                                  onBlur={(event) =>
                                    void saveItem(item, {
                                      unit_override:
                                        event.currentTarget.value.trim() ||
                                        null,
                                    })
                                  }
                                />
                              </label>
                              {item.amount === null && !item.amount_text && (
                                <span className="shopping-unspecified">
                                  Menge offen
                                </span>
                              )}
                            </div>
                            {item.sources.length > 0 && (
                              <details className="shopping-sources">
                                <summary>
                                  {item.sources.length === 1
                                    ? "Aus 1 geplantem Gericht"
                                    : `Aus ${item.sources.length} geplanten Gerichten`}
                                </summary>
                                <ul>
                                  {item.sources.map((source, index) => (
                                    <li
                                      key={`${source.recipe_id}-${source.planned_date}-${index}`}
                                    >
                                      <strong>{source.recipe_title}</strong>
                                      <time dateTime={source.planned_date}>
                                        {formatShortDate(
                                          new Date(
                                            `${source.planned_date}T12:00:00`,
                                          ),
                                        )}
                                      </time>
                                      {source.note && (
                                        <span>{source.note}</span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </div>
                          <label className="shopping-category-select">
                            <span className="visually-hidden">
                              Kategorie für {item.name}
                            </span>
                            <select
                              aria-label={`Kategorie für ${item.name}`}
                              value={item.category_override ?? ""}
                              disabled={savingItem !== null}
                              onChange={(event) =>
                                void saveItem(item, {
                                  category_override: event.target.value || null,
                                })
                              }
                            >
                              <option value="">
                                Automatisch ({item.category})
                              </option>
                              {shoppingList.categories.map((categoryOption) => (
                                <option
                                  key={categoryOption}
                                  value={categoryOption}
                                >
                                  {categoryOption}
                                </option>
                              ))}
                            </select>
                          </label>
                          {item.manual && (
                            <button
                              className="shopping-remove"
                              type="button"
                              aria-label={`${item.name} entfernen`}
                              disabled={savingItem !== null}
                              onClick={() => void removeManualItem(item)}
                            >
                              ×
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
            {shoppingList.always_available.length > 0 && (
              <details className="shopping-always-section">
                <summary>
                  Immer da ({shoppingList.always_available.length})
                </summary>
                <ul>
                  {shoppingList.always_available.map((ingredient) => (
                    <li key={ingredient.ingredient_id}>
                      <span>
                        <strong>{ingredient.name}</strong>
                        <small>{ingredient.category}</small>
                      </span>
                      <div>
                        <button
                          className="shopping-always-action"
                          type="button"
                          disabled={savingItem !== null}
                          onClick={() =>
                            void saveAlwaysAvailable(
                              ingredient.ingredient_id,
                              true,
                            )
                          }
                        >
                          Fast leer
                        </button>
                        <button
                          className="shopping-always-action shopping-always-remove"
                          type="button"
                          disabled={savingItem !== null}
                          onClick={() =>
                            void unmarkAlwaysAvailable(ingredient.ingredient_id)
                          }
                        >
                          Entmarkieren
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <form className="shopping-manual-form" onSubmit={addManualItem}>
            <div className="shopping-section-heading">
              <h2>Manuellen Eintrag hinzufügen</h2>
            </div>
            <div className="shopping-manual-fields">
              <label className="form-field">
                Artikel
                <input
                  required
                  maxLength={200}
                  value={manualName}
                  onChange={(event) => setManualName(event.target.value)}
                  placeholder="z. B. Küchenrolle"
                />
              </label>
              <label className="form-field">
                Menge
                <input
                  value={manualQuantity}
                  onChange={(event) => setManualQuantity(event.target.value)}
                  placeholder="z. B. 2 oder nach Geschmack"
                />
              </label>
              <label className="form-field">
                Einheit
                <input
                  maxLength={40}
                  value={manualUnit}
                  onChange={(event) => setManualUnit(event.target.value)}
                  placeholder="z. B. Packungen"
                />
              </label>
              <label className="form-field">
                Kategorie
                <select
                  value={manualCategory}
                  onChange={(event) => setManualCategory(event.target.value)}
                >
                  <option value="">Automatisch</option>
                  {shoppingList.categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button button-primary"
                disabled={savingItem !== null}
                type="submit"
              >
                Hinzufügen
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}

export default ShoppingListPage;
