import { useState } from "react";
import { Link } from "react-router-dom";
import { uploadTransfer } from "../../api/transfer";
import type { RecipeTransferPreview } from "../../api/transfer";

function RecipeTransferPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<RecipeTransferPreview | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function showPreview() {
    if (!file) {
      setError("Bitte wähle eine JSON-Datei aus.");
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const result = await uploadTransfer<RecipeTransferPreview>(
        "/recipes/preview",
        file,
      );
      setPreview(result);
      setSelected(
        result.items
          .filter((item) => !item.duplicate)
          .map((item) => item.index),
      );
    } catch (cause) {
      setPreview(null);
      setError(
        cause instanceof Error ? cause.message : "Vorschau fehlgeschlagen.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function importSelected() {
    if (!file || selected.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const result = await uploadTransfer<{ imported: number }>(
        "/recipes/import",
        file,
        selected,
      );
      setMessage(`${result.imported} Rezepte importiert.`);
      setPreview(null);
      setSelected([]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Import fehlgeschlagen.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="recipe-editor-page">
      <Link className="text-link" to="/rezepte">
        ← Zur Rezeptübersicht
      </Link>
      <h1>Rezepte aus JSON importieren</h1>
      <p className="intro">
        Vorhandene Rezepte werden nicht überschrieben. Gleichnamige Rezepte sind
        zunächst abgewählt.
      </p>
      <label className="form-field">
        JSON-Datei (maximal 50 MB)
        <input
          type="file"
          accept=".json,application/json"
          disabled={loading}
          onChange={(event) => {
            setFile(event.currentTarget.files?.[0] ?? null);
            setPreview(null);
            setMessage(null);
            setError(null);
          }}
        />
      </label>
      <button
        className="button button-secondary"
        type="button"
        disabled={loading}
        onClick={() => void showPreview()}
      >
        Vorschau erstellen
      </button>
      {preview && (
        <section>
          <h2>Rezepte auswählen</h2>
          {preview.items.length === 0 && (
            <p>Die Datei enthält keine Rezepte.</p>
          )}
          {preview.items.map((item) => (
            <label className="transfer-recipe" key={item.index}>
              <input
                type="checkbox"
                checked={selected.includes(item.index)}
                disabled={loading}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((current) =>
                    checked
                      ? [...current, item.index]
                      : current.filter((index) => index !== item.index),
                  );
                }}
              />
              <span>
                <strong>{item.title}</strong>{" "}
                {item.duplicate && "(Name bereits vorhanden)"}
                <br />
                {item.ingredient_count} Zutaten{" "}
                {item.description && `· ${item.description}`}
              </span>
            </label>
          ))}
          <button
            className="button button-primary"
            type="button"
            disabled={loading || selected.length === 0}
            onClick={() => void importSelected()}
          >
            Ausgewählte Rezepte importieren
          </button>
        </section>
      )}
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export default RecipeTransferPage;
