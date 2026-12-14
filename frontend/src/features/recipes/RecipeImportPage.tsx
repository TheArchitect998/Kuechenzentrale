import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { importRecipePdf } from "../../api/recipes";

function RecipeImportPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Bitte wähle eine PDF-Datei aus.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const preview = await importRecipePdf(file);
      navigate("/rezepte/neu", { state: { importedRecipe: preview } });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Das PDF konnte nicht gelesen werden.",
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
      <p className="eyebrow">REZEPT AUS PDF</p>
      <h1>PDF-Rezept importieren</h1>
      <p className="intro">
        Text-PDFs werden direkt gelesen. Gescannte Seiten verarbeitet die lokale
        Texterkennung; deine Datei wird nicht an externe Dienste übertragen.
      </p>

      <form className="form-section" onSubmit={handleSubmit}>
        <label className="form-field form-field-wide">
          PDF-Datei
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={loading}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <small>Maximal 15 MB und 30 Seiten.</small>
        </label>
        {error && (
          <p className="form-message form-message-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button
            className="button button-primary"
            type="submit"
            disabled={loading}
          >
            {loading ? "PDF wird gelesen …" : "Vorschau erstellen"}
          </button>
        </div>
      </form>

      <p className="intro">
        Du kannst Name, Zutaten, Mengen und Zubereitung in der Vorschau
        korrigieren. Erst mit „Rezept speichern“ wird ein Rezept angelegt.
      </p>
    </section>
  );
}

export default RecipeImportPage;
